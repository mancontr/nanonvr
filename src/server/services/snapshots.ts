import { grabFrame } from './ffmpeg'
import * as mediamtx from './mediamtx'

// Snapshots are shared for a short while, so many viewers cost the same as one
const SNAPSHOT_TTL = 2000
const snapshots = new Map<string, { time: number, promise: Promise<Buffer> }>()

/**
 * A JPEG frame from the stream we are already receiving.
 * A grab still in progress is always shared. A finished one is reused only if
 * it is younger than maxAgeMs (pass 0 to get a frame from after this call).
 */
export const getSnapshot = (camId: string, maxAgeMs = SNAPSHOT_TTL): Promise<Buffer> => {
  const cached = snapshots.get(camId)
  // Pending ones (time = Infinity) are always shared
  if (cached && (cached.time === Infinity || Date.now() - cached.time < maxAgeMs)) return cached.promise
  const entry = { time: Infinity, promise: grabFrame(mediamtx.getRtmpUrl(camId)) }
  snapshots.set(camId, entry)
  entry.promise.then(
    () => { entry.time = Date.now() },
    () => { if (snapshots.get(camId) === entry) snapshots.delete(camId) }
  )
  return entry.promise
}
