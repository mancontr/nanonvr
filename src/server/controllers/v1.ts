/**
 * Integration API (v1)
 *
 * A small, stable API for other systems (ie: Home Assistant) to integrate
 * NanoNVR. It does not depend on any of them, and it is separate from the
 * API of the web UI, which may change at any time.
 *
 * Every request needs the server token, as "Authorization: Bearer <token>".
 *
 *   GET  /api/v1/info                          Server info
 *   GET  /api/v1/cameras                       Every camera, with its state
 *   GET  /api/v1/cameras/:id                   A camera, with its state
 *   GET  /api/v1/cameras/:id/snapshot          JPEG from its live stream
 *   POST /api/v1/cameras/:id/capture           Saves a snapshot as an event
 *   GET  /api/v1/cameras/:id/events?limit=N    Its latest events
 *   GET  /api/v1/cameras/:id/events/:eventId   An event file (JPEG or MP4)
 *   GET  /api/v1/stream                        Server-Sent Events, see below
 *
 * Live streams are served over RTSP at rtsp://nanonvr:<token>@<host>:<port>/<id>,
 * where the port comes from /api/v1/info.
 *
 * The stream sends these events, each with a JSON payload:
 *   cameras         Every camera, with its state. Always the first one.
 *   camera          A camera that was added, or whose state changed.
 *   camera_removed  { "id": string }
 *   event           A new event (see below), saved by a camera or a capture.
 * A ":" comment is sent every 30s as a keepalive.
 */

import fs from 'fs'
import path from 'path'
import { RequestHandler, Response, Router } from 'express'
import pkg from '../../../package.json'
import { Camera, Event } from 'src/types'
import bus, { EventSource } from '../services/bus'
import * as cameras from '../services/cameras'
import { getConfig } from '../services/config'
import db from '../services/db'
import { captureEvent, getEventTime } from '../services/events'
import * as mediamtx from '../services/mediamtx'
import { getServerId, requireToken } from '../services/auth'
import { getThumb } from './cameras'

const API_VERSION = 1
const KEEPALIVE_INTERVAL = 30000
const MAX_EVENTS = 100
const EVENT_ID_RE = /^[\w -]+\.\w+$/

// --- Representations ---

interface ApiEvent {
  id: string
  camera: string
  time: string // ISO 8601
  type: 'image' | 'video'
  source?: EventSource // Only known for new events
}

interface ApiCamera {
  id: string
  name: string
  recording: {
    status: mediamtx.RecorderStatus
  }
  last_event: ApiEvent | null // Last image event
}

const toApiEvent = (event: Event, source?: EventSource): ApiEvent => ({
  id: event.filename,
  camera: event.uuid,
  time: new Date(getEventTime(event.filename) ?? 0).toISOString(),
  type: event.isVideo ? 'video' : 'image',
  ...(source ? { source } : {}),
})

const toApiCamera = (cam: Camera): ApiCamera => {
  const lastEvent = db.getLastImageEvent(cam.uuid)
  return {
    id: cam.uuid,
    name: cam.name,
    recording: { status: mediamtx.getCachedStatus(cam.uuid) },
    last_event: lastEvent ? toApiEvent(lastEvent) : null,
  }
}

// --- Handlers ---

const withCamera = (handler: (cam: Camera, ...args: Parameters<RequestHandler>) => any): RequestHandler =>
  async (req, res, next) => {
    const cam = cameras.getCamera(req.params.id)
    if (!cam) {
      res.status(404).send({ error: 'Camera not found' })
      return
    }
    try {
      await handler(cam, req, res, next)
    } catch (e) {
      next(e)
    }
  }

const getInfo: RequestHandler = (_, res) => {
  res.send({
    id: getServerId(),
    name: 'NanoNVR',
    version: pkg.version,
    api_version: API_VERSION,
    rtsp: { port: mediamtx.getRtspPort() },
  })
}

const listCameras: RequestHandler = (_, res) => {
  res.send(cameras.getCameras().map(toApiCamera))
}

const getCamera = withCamera((cam, _, res) => {
  res.send(toApiCamera(cam))
})

const capture = withCamera(async (cam, _, res) => {
  try {
    res.send(toApiEvent(await captureEvent(cam.uuid), 'capture'))
  } catch (e) {
    res.status(503).send({ error: e.message })
  }
})

const listEvents = withCamera((cam, req, res) => {
  const limit = Math.min(Math.max(parseInt(String(req.query.limit)) || 20, 1), MAX_EVENTS)
  res.send(db.getCameraEvents(cam.uuid, limit).map(e => toApiEvent(e)))
})

const getEventFile = withCamera((cam, req, res) => {
  const { eventId } = req.params
  const folder = path.resolve(getConfig().folders.video, cam.uuid, 'events')
  if (!EVENT_ID_RE.test(eventId) || !fs.existsSync(path.join(folder, eventId))) {
    res.status(404).send({ error: 'Event not found' })
    return
  }
  res.sendFile(eventId, { root: folder, maxAge: '1y', immutable: true })
})

// --- Event stream ---

const clients = new Set<Response>()

const send = (res: Response, event: string, data: any) => {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
}

const broadcast = (event: string, data: any) => {
  for (const res of clients) send(res, event, data)
}

const stream: RequestHandler = (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    // no-transform keeps the compression middleware from buffering it
    'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive',
  })
  res.flushHeaders()
  const all = cameras.getCameras().map(toApiCamera)
  send(res, 'cameras', all)
  // What everyone has now; announceCameras sends what changes from here
  knownCameras = new Map(all.map(cam => [cam.id, JSON.stringify(cam)]))
  clients.add(res)
  const keepalive = setInterval(() => res.write(': keepalive\n\n'), KEEPALIVE_INTERVAL)
  req.on('close', () => {
    clearInterval(keepalive)
    clients.delete(res)
  })
}

// Cameras as last sent to the clients, to tell what changed
let knownCameras = new Map<string, string>()

const announceCameras = () => {
  if (!clients.size) return // Whoever connects gets them all anyway
  const current = new Map(cameras.getCameras().map(cam => {
    const api = toApiCamera(cam)
    return [cam.uuid, JSON.stringify(api)] as const
  }))
  for (const [id, json] of current) {
    if (knownCameras.get(id) !== json) broadcast('camera', JSON.parse(json))
  }
  for (const id of knownCameras.keys()) {
    if (!current.has(id)) broadcast('camera_removed', { id })
  }
  knownCameras = current
}

bus.on('configUpdated', announceCameras)
bus.on('cameraStatus', announceCameras)
bus.on('eventSaved', (event, _, source) => {
  broadcast('event', toApiEvent(event, source))
  // Image events are each camera's last event
  if (!event.isVideo) announceCameras()
})

// --- Router ---

const router = Router()
router.use(requireToken)
router.get('/info', getInfo)
router.get('/cameras', listCameras)
router.get('/cameras/:id', getCamera)
router.get('/cameras/:id/snapshot', getThumb)
router.post('/cameras/:id/capture', capture)
router.get('/cameras/:id/events', listEvents)
router.get('/cameras/:id/events/:eventId', getEventFile)
router.get('/stream', stream)

export default router
