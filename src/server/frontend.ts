import fs from 'node:fs'
import path from 'node:path'
import express, { Request, RequestHandler, Router } from 'express'

/*
 * Everything the server needs to serve the web UI. It comes either from the
 * build folder (production) or from Vite's dev server (see dev.ts).
 */
export interface Frontend {
  /** Serves the app's files (scripts, styles, images...) */
  assets: RequestHandler
  /**
   * Returns the HTML page, still with its default <base>. It's the same for
   * every route: routing happens on the client.
   */
  getIndex: () => Promise<string>
}

/*
 * Mount path
 * ----------
 * Usually the app lives at the root of its host, but as a Home Assistant
 * add-on it is reached through ingress, under a path like
 * /api/hassio_ingress/<token>/. The Supervisor strips that prefix before
 * proxying each request to us, and tells us what it was on the X-Ingress-Path
 * header.
 *
 * The build only uses relative URLs, and index.html carries a <base> tag that
 * we point to the mount path on every request. That way assets resolve
 * properly from any route (even on a reload of /config/...), and the client
 * reads its basename from document.baseURI (see src/util/basename.ts).
 */

const DEFAULT_BASE = '<base href="/" />'

// A plain absolute path, as the Supervisor sends it. Anything else is ignored,
// so the header can't be used to inject markup into the page.
const VALID_MOUNT_PATH = /^(\/[\w-]+)+$/

export const getMountPath = (req: Request): string => {
  const ingressPath = req.get('X-Ingress-Path')
  return ingressPath && VALID_MOUNT_PATH.test(ingressPath) ? ingressPath : ''
}

const checkIndex = (html: string) => {
  if (!html.includes(DEFAULT_BASE)) {
    throw new Error(`index.html must contain ${DEFAULT_BASE} for the server to rewrite`)
  }
}

export const setBase = (html: string, mountPath: string): string => {
  checkIndex(html)
  return html.replace(DEFAULT_BASE, `<base href="${mountPath}/" />`)
}

/** Serves the UI from a Vite build */
export const buildFrontend = (dir: string): Frontend => {
  const index = fs.readFileSync(path.join(dir, 'index.html'), 'utf8')
  checkIndex(index) // Fail on startup, not on the first request

  const assets = Router()
  // Hashed files: cache them forever, and never answer with the page instead
  assets.use('/assets', express.static(path.join(dir, 'assets'), {
    immutable: true,
    maxAge: '1y',
    index: false,
    fallthrough: false,
  }))
  // Public files (favicon, images...) keep their names, so no long cache
  assets.use(express.static(dir, { index: false }))

  return { assets, getIndex: async () => index }
}
