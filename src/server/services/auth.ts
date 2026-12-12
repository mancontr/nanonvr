/**
 * Auth Service
 *
 * NanoNVR has a single secret, the server token. It grants access to the
 * integration API (as a Bearer token) and to the RTSP streams that MediaMTX
 * exposes on the network (user "nanonvr", with the token as password).
 *
 * It is generated on the first start and kept in the config file, unless it
 * is set through the NANONVR_TOKEN environment variable.
 * The web UI and its API are not protected by it (yet).
 */

import { randomBytes, randomUUID, timingSafeEqual } from 'crypto'
import { RequestHandler } from 'express'
import { ServerConfig } from 'src/types'
import { getConfig, setConfig } from './config'

export const RTSP_USER = 'nanonvr'

let server: Required<ServerConfig> = null

/**
 * The stable id and token of this server, created on first use
 */
const getServer = (): Required<ServerConfig> => {
  if (server) return server
  const config = getConfig()
  const saved = config.server || {}
  if (!saved.uuid || !saved.token) {
    const generated = {
      uuid: saved.uuid || randomUUID(),
      token: saved.token || randomBytes(24).toString('base64url'),
    }
    server = generated // Before saving, as listeners may ask for it
    setConfig({ ...config, server: generated })
    if (!saved.token) console.log('[auth] Generated a new server token. It is stored in nanonvr.yml (server.token).')
  } else {
    server = { uuid: saved.uuid, token: saved.token }
  }
  if (process.env.NANONVR_TOKEN) server = { ...server, token: process.env.NANONVR_TOKEN }
  return server
}

export const getServerId = () => getServer().uuid
export const getToken = () => getServer().token

const isValidToken = (candidate: string) => {
  const expected = Buffer.from(getToken())
  const given = Buffer.from(candidate)
  return given.length === expected.length && timingSafeEqual(given, expected)
}

/**
 * Rejects requests without "Authorization: Bearer <token>"
 */
export const requireToken: RequestHandler = (req, res, next) => {
  const match = req.get('Authorization')?.match(/^Bearer (.+)$/)
  if (match && isValidToken(match[1])) return next()
  res.status(401).set('WWW-Authenticate', 'Bearer').send({ error: 'Unauthorized' })
}
