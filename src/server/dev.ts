// Development entry point: serves the UI through Vite, with hot reload
import 'dotenv/config'
import fs from 'node:fs/promises'
import { createServer } from 'vite'
import { start } from 'src/server/app'

const main = async () => {
  const vite = await createServer({
    server: { middlewareMode: true },
    appType: 'custom', // We serve the page ourselves, as in production
  })
  await start({
    assets: vite.middlewares,
    getIndex: async () => vite.transformIndexHtml('/', await fs.readFile('index.html', 'utf8')),
  })
}

main().catch(e => {
  console.error('Failed to start:', e)
  process.exit(1)
})
