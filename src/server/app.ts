import path from 'node:path'
import compression from 'compression'
import express, { ErrorRequestHandler } from 'express'
import api from 'src/server'
import { init } from 'src/server/services/config'
import { Frontend, getMountPath, setBase } from 'src/server/frontend'
// All other services MUST be imported, but
// they don't need to be initialised manually.
// They will wait for a signal on the bus to start working.
import 'src/server/services/cleanup'
import 'src/server/services/db'
import 'src/server/services/mediamtx'
import 'src/server/services/fswatch'
import 'src/server/services/ftp'
import 'src/server/services/mqtt'
import 'src/server/services/discovery'

const port = parseInt(process.env.PORT) || 3000

const handleErrors: ErrorRequestHandler = (err, _req, res, _next) => {
  // Errors from Express itself (ie: a missing static file) carry their status
  const status = err.status >= 400 && err.status < 500 ? err.status : 500
  if (status === 500) console.error('Error handling request:', err)
  if (res.headersSent) return res.end()
  res.status(status).send(status === 500 ? 'Internal Server Error' : 'Error ' + status)
}

export const start = async (frontend: Frontend) => {
  await init()

  const app = express()
  app.disable('x-powered-by')
  // Only for compressible types (JSON, HTML, JS...): video, images and HLS
  // playlists go untouched, so live and playback streams are not delayed
  app.use(compression())
  app.use(express.json())

  app.use(api)
  app.use(frontend.assets)

  // Any other page is a route of the client-side app
  app.get('*', async (req, res, next) => {
    if (path.extname(req.path)) return next() // A missing file: 404
    try {
      const html = setBase(await frontend.getIndex(), getMountPath(req))
      res.set({ 'Cache-Control': 'no-cache', 'Vary': 'X-Ingress-Path' })
      res.type('html').send(html)
    } catch (e) {
      next(e)
    }
  })

  app.use(handleErrors)

  app.listen(port, () => {
    console.log('Server running at: http://localhost:' + port)
  })
}
