// Bundles the server into a single file. Only `dependencies` stay external
// (native modules, mostly): they are the only packages the Docker image
// installs, so everything else must be bundled.
import { readFileSync } from 'node:fs'
import { build } from 'esbuild'

const pkg = JSON.parse(readFileSync('package.json', 'utf8'))

await build({
  entryPoints: ['src/server/main.ts'],
  outfile: 'build/server/server.js',
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  sourcemap: true,
  external: Object.keys(pkg.dependencies),
  logLevel: 'info',
})
