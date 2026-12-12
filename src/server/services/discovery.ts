/**
 * Discovery Service
 *
 * When running as a Home Assistant add-on, announces this server through the
 * Supervisor, so Home Assistant offers to set up the NanoNVR integration with
 * no input from the user. Elsewhere, the integration is set up by hand, with
 * the URL of this server and its token.
 */

import os from 'os'
import bus from './bus'
import { getToken } from './auth'
import { announceDiscovery, isSupervised } from './hass'

const announce = async () => {
  if (!isSupervised()) return
  try {
    await announceDiscovery('nanonvr', {
      // Add-ons reach each other by hostname, which is the container's one
      host: process.env.NANONVR_HOST || os.hostname(),
      port: parseInt(process.env.PORT) || 3000,
      token: getToken(),
    })
    console.log('[discovery] Announced to Home Assistant.')
  } catch (e) {
    console.warn('[discovery] Could not announce to Home Assistant:', e.message)
  }
}

bus.once('configLoaded', () => { announce() })
