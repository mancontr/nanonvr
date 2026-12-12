const token: string = process.env.SUPERVISOR_TOKEN

export const isSupervised = () => !!token

export const apiCall = async (route: string, method = 'GET', body?: any) => {
  if (!token) throw new Error('[HASS] No token available')
  const response = await fetch('http://supervisor' + route, {
    method,
    headers: {
      'Authorization': 'Bearer ' + token,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!response.ok) throw new Error('[HASS] Bad response: ' + response.status)
  const data = await response.json()
  return data.data || data
}

export interface HassMqtt {
  host: string
  port: number
  username: string
  password: string
}

export const getMqttInfo = (): Promise<HassMqtt> => apiCall('/services/mqtt')

export interface HassHAInfo {
  internal_url: string
  // ... and many more
}

export const getHaInfo = (): Promise<HassHAInfo> => apiCall('/core/api/config')

/**
 * Announces a service to Home Assistant, which will offer to set up the
 * integration of the same name with this config
 */
export const announceDiscovery = (service: string, config: any) =>
  apiCall('/discovery', 'POST', { service, config })
