import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { exportPlugin } from './scripts/render-server.mjs'
import * as model from './src/project/model'

const headers = { 'Permissions-Policy': 'microphone=()' }

export default defineConfig({
  plugins: [react(), exportPlugin(model)],
  server: { headers, watch: { ignored: ['**/out/**'] } },
  preview: { headers },
})
