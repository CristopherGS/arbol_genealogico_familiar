import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readdirSync, writeFileSync, mkdirSync, existsSync } from 'fs'
import { resolve } from 'path'

const IMAGE_EXT = /\.(jpg|jpeg|png|webp|gif|JPG|JPEG|PNG|WEBP|GIF)$/

function generateCollageManifest(root) {
  const dir = resolve(root, 'public/collage')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  const files = readdirSync(dir)
    .filter(f => IMAGE_EXT.test(f))
    .sort()
    .map(f => `/collage/${f}`)
  const json = JSON.stringify(files, null, 2)
  writeFileSync(resolve(dir, 'manifest.json'), json)
  // Static copy for direct import — avoids fetch/StrictMode issues
  const dataDir = resolve(root, 'src/data')
  if (!existsSync(dataDir)) mkdirSync(dataDir, { recursive: true })
  writeFileSync(resolve(dataDir, 'collageManifest.json'), json)
}

function collageManifestPlugin() {
  let projectRoot
  return {
    name: 'collage-manifest',
    configResolved(config) {
      projectRoot = config.root
    },
    buildStart() {
      generateCollageManifest(projectRoot)
    },
    configureServer(server) {
      generateCollageManifest(server.config.root)
      const refresh = (filePath) => {
        if (filePath.replace(/\\/g, '/').includes('/public/collage/')) {
          generateCollageManifest(server.config.root)
          server.ws.send({ type: 'full-reload' })
        }
      }
      server.watcher.on('add', refresh)
      server.watcher.on('unlink', refresh)
    },
  }
}

export default defineConfig({
  plugins: [react(), collageManifestPlugin()],
})