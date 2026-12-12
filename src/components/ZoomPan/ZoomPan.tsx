import React, { useEffect, useRef } from 'react'
import './ZoomPan.sass'

const MAX_SCALE = 8
// Movement (px) after which a press is a drag, not a click
const CLICK_TOLERANCE = 5

interface Point { x: number, y: number }

interface ZoomPanProps {
  children: React.ReactNode
}

/**
 * Lets the user zoom into its content (a video): pinch or mouse wheel to zoom,
 * drag to pan while zoomed, double click to reset. Clicks don't reach the
 * parents while zoomed, nor when they were really a drag or a pinch.
 */
const ZoomPan = ({ children }: ZoomPanProps) => {
  const root = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const view = useRef({ s: 1, x: 0, y: 0 })
  const pointers = useRef(new Map<number, Point>())
  // Gesture baseline, reset each time a finger is added or removed
  const base = useRef({ s: 1, x: 0, y: 0, mid: { x: 0, y: 0 }, dist: 1 })
  const dragged = useRef(false)
  const pressStart = useRef<Point>(null)

  // The rectangle the video is really drawn on (object-fit: contain), unscaled
  const contentRect = () => {
    const W = root.current.clientWidth
    const H = root.current.clientHeight
    const video = inner.current.querySelector('video')
    if (!video?.videoWidth) return { ox: 0, oy: 0, cw: W, ch: H, W, H }
    const fit = Math.min(W / video.videoWidth, H / video.videoHeight)
    const cw = video.videoWidth * fit
    const ch = video.videoHeight * fit
    return { ox: (W - cw) / 2, oy: (H - ch) / 2, cw, ch, W, H }
  }

  // Keep the content covering the view (or centered, if smaller)
  const clampAxis = (t: number, s: number, o: number, c: number, total: number) =>
    c * s <= total
      ? (total - c * s) / 2 - o * s
      : Math.min(-o * s, Math.max(total - (o + c) * s, t))

  const apply = (s: number, x: number, y: number) => {
    s = Math.min(MAX_SCALE, Math.max(1, s))
    const { ox, oy, cw, ch, W, H } = contentRect()
    x = s === 1 ? 0 : clampAxis(x, s, ox, cw, W)
    y = s === 1 ? 0 : clampAxis(y, s, oy, ch, H)
    view.current = { s, x, y }
    inner.current.style.transform = `translate(${x}px, ${y}px) scale(${s})`
  }

  // Zoom keeping the given point (relative to root) still
  const zoomAt = (p: Point, from: { s: number, x: number, y: number }, s: number) => {
    s = Math.min(MAX_SCALE, Math.max(1, s))
    const k = s / from.s
    apply(s, p.x - (p.x - from.x) * k, p.y - (p.y - from.y) * k)
  }

  const local = (e: { clientX: number, clientY: number }): Point => {
    const r = root.current.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  const rebase = () => {
    const pts = Array.from(pointers.current.values())
    const mid = pts.length === 2
      ? { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 }
      : pts[0] || { x: 0, y: 0 }
    const dist = pts.length === 2 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1 : 1
    base.current = { ...view.current, mid, dist }
  }

  // Wheel listener must be non-passive to prevent the page from scrolling
  useEffect(() => {
    const el = root.current
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      zoomAt(local(e), view.current, view.current.s * Math.exp(-e.deltaY * 0.002))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  return (
    <div
      className="zoom-pan"
      ref={root}
      onPointerDown={(e) => {
        root.current.setPointerCapture(e.pointerId)
        const p = local(e)
        if (pointers.current.size === 0) {
          dragged.current = false
          pressStart.current = p
        } else {
          dragged.current = true // Multi-touch is never a click
        }
        pointers.current.set(e.pointerId, p)
        rebase()
      }}
      onPointerMove={(e) => {
        if (!pointers.current.has(e.pointerId)) return // Just a hover
        const p = local(e)
        pointers.current.set(e.pointerId, p)
        if (pressStart.current && Math.hypot(p.x - pressStart.current.x, p.y - pressStart.current.y) > CLICK_TOLERANCE) {
          dragged.current = true
        }
        const pts = Array.from(pointers.current.values())
        const b = base.current
        if (pts.length === 1) {
          if (b.s > 1) apply(b.s, b.x + p.x - b.mid.x, b.y + p.y - b.mid.y)
        } else if (pts.length === 2) {
          const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 }
          const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)
          // Zoom around the starting midpoint, then follow the midpoint
          const s = Math.min(MAX_SCALE, Math.max(1, b.s * dist / b.dist))
          const k = s / b.s
          apply(s, mid.x - (b.mid.x - b.x) * k, mid.y - (b.mid.y - b.y) * k)
        }
      }}
      onPointerUp={(e) => { pointers.current.delete(e.pointerId); rebase() }}
      onPointerCancel={(e) => { pointers.current.delete(e.pointerId); rebase() }}
      onClick={(e) => { if (dragged.current || view.current.s > 1) e.stopPropagation() }}
      onDoubleClick={(e) => { e.stopPropagation(); apply(1, 0, 0) }}
    >
      <div className="zoom-pan-inner" ref={inner}>
        {children}
      </div>
    </div>
  )
}

export default ZoomPan
