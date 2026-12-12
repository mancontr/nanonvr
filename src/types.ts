export interface Camera {
  uuid: string
  name: string
  streamMain: string
  streamSub?: string
  snapshot?: string
}

export interface CameraStatus {
  status: 'IDLE' | 'ACTIVE' | 'RESTARTING'
  logs: string[]
}

export interface Track {
  uuid: string
  filename: string
  filesize: number
  length: number
}

export interface Event {
  uuid: string
  filename: string
  filesize: number
  originalName: string
  isVideo: boolean
}

export interface TrackGroup {
  start: string
  end: string
  tracks: string[]
}

export interface PlayPoint {
  camId: string
  ts?: number
}

export interface FoldersConfig {
  config: string
  video: string
}

export interface StorageConfig {
  maxPercent?: number
  eventRetentionDays?: number
}

export interface FtpConfig {
  host: string
  port: number
  dataPort: number
}

export interface MqttConfig {
  url?: string
}

export interface ServerConfig {
  uuid?: string // Stable id of this NVR, for integrations
  token?: string // Grants access to the integration API and the RTSP streams
}

export interface Config {
  server?: ServerConfig
  cameras?: Camera[]
  folders?: FoldersConfig
  ftp?: FtpConfig
  mqtt?: MqttConfig
  storage?: StorageConfig
}
