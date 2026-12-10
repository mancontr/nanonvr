// Production entry point: serves the UI from the build folder
import 'dotenv/config'
import path from 'node:path'
import { start } from 'src/server/app'
import { buildFrontend } from 'src/server/frontend'

start(buildFrontend(path.resolve('build', 'client'))).catch(e => {
  console.error('Failed to start:', e)
  process.exit(1)
})
