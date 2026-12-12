import fs from 'fs'
import path from 'path'
import { Event } from 'src/types'
import bus, { EventSource } from './bus'
import db from './db'
import { getConfig } from './config'
import { getSnapshot } from './snapshots'

interface EventInfo {
  ts: number // When it happened, which names the file
  originalName: string
  isVideo: boolean
  source: EventSource
}

/**
 * Event filename for a timestamp: "YYYYMMDD HHMMSS mmm" (UTC).
 * Cleanup and the UI rely on this format.
 */
const getEventName = (ts: number) => new Date(ts).toISOString()
  .replace(/[T.]/g, ' ')
  .replace(/[Z:\-]/g, '')

const EVENT_NAME_RE = /^(\d{4})(\d{2})(\d{2}) (\d{2})(\d{2})(\d{2}) (\d{3})/

/**
 * When an event happened (ms timestamp), from its filename
 */
export const getEventTime = (filename: string): number | null => {
  const m = filename.match(EVENT_NAME_RE)
  if (!m) return null
  const [, y, mo, d, h, mi, s, ms] = m.map(Number)
  return Date.UTC(y, mo - 1, d, h, mi, s, ms)
}

/**
 * Stores a file as an event of a camera
 */
export const saveEvent = (camId: string, buffer: Buffer, info: EventInfo): Event => {
  const folder = path.join(getConfig().folders.video, camId, 'events')
  fs.mkdirSync(folder, { recursive: true })
  const ext = info.isVideo ? '.mp4' : '.jpg'
  // Never overwrite another event from the same millisecond
  let ts = info.ts
  while (fs.existsSync(path.join(folder, getEventName(ts) + ext))) ts++
  const filename = getEventName(ts) + ext
  fs.writeFileSync(path.join(folder, filename), buffer)
  const event = db.addEvent(camId, {
    uuid: camId,
    filename,
    filesize: buffer.byteLength,
    originalName: info.originalName,
    isVideo: info.isVideo,
  })
  bus.emit('eventSaved', event, buffer, info.source)
  return event
}

const pendingCaptures = new Map<string, Promise<Event>>()

/**
 * Stores a snapshot of the live stream as an event, timed at the request.
 * The frame is the next keyframe (or the one a grab in progress gets), so
 * it may be up to a GOP away from that instant.
 * Requests made while a capture is in progress join it, as they would get
 * the very same frame.
 */
export const captureEvent = (camId: string): Promise<Event> => {
  if (pendingCaptures.has(camId)) return pendingCaptures.get(camId)
  const ts = Date.now()
  const promise = getSnapshot(camId, 0)
    .then(jpeg => saveEvent(camId, jpeg, { ts, originalName: 'capture.jpg', isVideo: false, source: 'capture' }))
    .finally(() => pendingCaptures.delete(camId))
  pendingCaptures.set(camId, promise)
  return promise
}
