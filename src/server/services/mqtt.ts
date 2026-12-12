import { getMqttInfo } from "./hass"
import * as mqtt from 'async-mqtt'
import bus from "./bus"
import { getConfig } from "./config"
import pkg from '../../../package.json'
import fs from 'fs'
import path from 'path'
import { Event } from 'src/types'
import db from './db'
import { captureEvent } from './events'

// Pressing a camera's "Capture" button in HA publishes here
const CAPTURE_TOPIC = /^nanonvr\/cams\/([^/]+)\/capture$/

let client = null

const initialize = async () => {
  const url = await getMqttUrl()
  if (!url) return
  try {
    client = mqtt.connect(url)
  } catch (e) {
    console.error('[MQTT] Cannot connect to server:', e)
    return
  }
  client.on('message', handleMessage)
  client.on('connect', async () => {
    console.log('[MQTT] Connected to server.')
    try {
      await client.subscribe('nanonvr/cams/+/capture', { qos: 1 })
      await syncDevices()
      await syncStates()
      await syncLastEvents()
    } catch (e) {
      console.error('[MQTT] Error syncing initial state:', e.message)
    }
  })
}

// Sync device definitions
export const syncDevices = async () => {
  if (!client) return

  // Create the NVR device itself
  await client.publish(
    'homeassistant/device/nanonvr/server/config',
    JSON.stringify({
      device: {
        name: 'NanoNVR Server',
        identifiers: 'nanonvr_server',
        manufacturer: 'NanoNVR',
        sw_version: pkg.version,
      },
      origin: {
        name: 'nanonvr',
        sw_version: pkg.version
      },
      components: {
        state: {
          platform: 'sensor',
          name: 'Status',
          unique_id: "nanonvr_server_status",
        }
      },
      state_topic: 'nanonvr/server/state'
    }),
    { qos: 2, retain: true }
  )

  // Create each camera device
  const cameras = getConfig().cameras
  for (const camera of cameras) {
    await client.publish(
      `homeassistant/device/nanonvr/cam_${camera.uuid}/config`,
      JSON.stringify({
        device: {
          name: `Camera ${camera.name}`,
          manufacturer: 'NanoNVR',
          identifiers: `nanonvr_cam_${camera.uuid}`,
          via_device: 'nanonvr_server'
        },
        origin: {
          name: 'nanonvr',
          sw_version: pkg.version
        },
        components: {
          motion: {
            platform: 'binary_sensor',
            device_class: 'motion',
            name: `Triggered`,
            unique_id: `nanonvr_cam_${camera.uuid}_motion`,
            value_template: "{{ value_json.motion }}"
          },
          recording: {
            platform: 'binary_sensor',
            device_class: 'running',
            name: `Recording`,
            unique_id: `nanonvr_cam_${camera.uuid}_recording`,
            value_template: "{{ value_json.recording }}"
          },
          capture: {
            platform: 'button',
            name: 'Capture',
            icon: 'mdi:camera',
            unique_id: `nanonvr_cam_${camera.uuid}_capture`,
            command_topic: `nanonvr/cams/${camera.uuid}/capture`,
          },
          last_event: {
            platform: 'image',
            name: 'Last event',
            unique_id: `nanonvr_cam_${camera.uuid}_last_event`,
            image_topic: `nanonvr/cams/${camera.uuid}/last_event`,
            content_type: 'image/jpeg',
          }
        },
        state_topic: `nanonvr/cams/${camera.uuid}/state`,
      }),
      { qos: 2, retain: true }
    )
  }
}

const handleMessage = async (topic: string) => {
  const camId = topic.match(CAPTURE_TOPIC)?.[1]
  if (!camId) return
  if (!getConfig().cameras?.some(c => c.uuid === camId)) {
    console.warn(`[MQTT] Capture requested for unknown camera: ${camId}`)
    return
  }
  try {
    await captureEvent(camId)
  } catch (e) {
    console.warn(`[MQTT] Capture failed for ${camId}:`, e.message)
  }
}

// Hold each camera status here for simple state sync
interface CamStatus {
  values: { [k: string]: 'ON' | 'OFF' }
  timers: { [k: string]: NodeJS.Timeout }
}
const statusMap = new Map<string, CamStatus>()
const motionDuration = 60 * 1000
const recordingDuration = 180 * 1000

const getStatus = (camId: string) => {
  if (!statusMap.has(camId)) {
    statusMap.set(camId, {
      values: {
        motion: 'OFF',
        recording: 'OFF',
      },
      timers: {}
    })
  }
  return statusMap.get(camId)
}

// Toggles ON a status field with auto-reset
const updateStatus = async (camId: string, field: string, durationMs: number) => {
  const topic = `nanonvr/cams/${camId}/state`
  const status: CamStatus = getStatus(camId)

  if (status.timers[field]) {
    global.clearTimeout(status.timers[field])
  }

  if (status.values[field] !== 'ON') {
    status.values[field] = 'ON'
    try {
      await client.publish(
        topic,
        JSON.stringify(status.values),
        { qos: 2 }
      )
    } catch (e) {
      console.warn('[MQTT] Could not send event:', e)
      throw e
    }
  }

  status.timers[field] = setTimeout(async () => {
    status.values[field] = 'OFF'
    try {
      await client.publish(
        topic,
        JSON.stringify(status.values),
        { qos: 2 }
      )
    } catch (e) {
      console.warn('[MQTT] Could not send event:', e)
      throw e
    }
  }, durationMs)
}

// Sync every device states
export const syncStates = async () => {
  if (!client) return
  const cameras = getConfig().cameras
  for (const camera of cameras) {
    const status = getStatus(camera.uuid)
    await client.publish(
      `nanonvr/cams/${camera.uuid}/state`,
      JSON.stringify(status.values),
      { qos: 2, retain: true }
    )
  }
}

// Publish an image event as the camera's "Last event" (retained, so HA gets
// it after a restart). Video events are skipped, as an image entity can't
// show them.
const publishLastEvent = async (event: Event, file: Buffer) => {
  if (!client || event.isVideo) return
  await client.publish(`nanonvr/cams/${event.uuid}/last_event`, file, { qos: 1, retain: true })
}

// Republish the last image event of every camera, in case the broker lost
// them, or some event happened while we were disconnected
const syncLastEvents = async () => {
  const config = getConfig()
  for (const camera of config.cameras) {
    const event = db.getLastImageEvent(camera.uuid)
    if (!event) continue
    const file = path.join(config.folders.video, camera.uuid, 'events', event.filename)
    if (!fs.existsSync(file)) continue
    await publishLastEvent(event, fs.readFileSync(file))
  }
}

// Send a motion event
export const sendEvent = async (camId: string) => {
  if (!client) return
  updateStatus(camId, 'motion', motionDuration)
}

// Send a recording event
export const sendRecording = async (camId: string) => {
  if (!client) return
  updateStatus(camId, 'recording', recordingDuration)
}

// Sources for the MQTT broker URL; first to return an URL is used
const urlSources: { name: string, get: () => Promise<string | null> }[] = [
  {
    name: 'config',
    get: async () => getConfig().mqtt?.url || null,
  },
  {
    name: 'env',
    get: async () => process.env.MQTT_URL || null,
  },
  {
    name: 'home-assistant',
    get: async () => {
      if (!process.env.SUPERVISOR_TOKEN) return null
      const data = await getMqttInfo()
      return `mqtt://${data.username}:${data.password}@${data.host}:${data.port}`
    },
  },
]

const getMqttUrl = async (): Promise<string | null> => {
  for (const { name, get } of urlSources) {
    try {
      const url = await get()
      if (url) {
        console.log(`[MQTT] Using broker config from ${name}.`)
        return url
      }
    } catch (e) {
      console.warn(`[MQTT] Source "${name}" failed:`, e.message)
    }
  }
  return null
}

bus.once('configLoaded', initialize)
bus.on('eventSaved', (event, file) => {
  publishLastEvent(event, file).catch(e => console.warn('[MQTT] Could not publish last event:', e.message))
})
