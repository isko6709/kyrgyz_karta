import fs from 'node:fs'
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

function readOverrideLayerIds(): string[] {
  const dir = path.resolve(process.cwd(), 'public/data/layers-override')
  if (!fs.existsSync(dir)) return []
  return fs
    .readdirSync(dir)
    .filter((file) => file.endsWith('.geojson'))
    .map((file) => file.replace(/\.geojson$/, ''))
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: {
    __OVERRIDE_LAYER_IDS__: JSON.stringify(readOverrideLayerIds()),
  },
  build: {
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (id.includes('maplibre-gl') || id.includes('react-map-gl')) {
            return 'maplibre';
          }
          if (id.includes('framer-motion')) {
            return 'motion';
          }
          if (id.includes('about.json')) {
            return 'about-data';
          }
        },
      },
    },
  },
})
