import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// GitHub Pages sirve el sitio en https://<usuario>.github.io/Seguimiento-2.0/
export default defineConfig({
  base: '/Seguimiento-2.0/',
  plugins: [react()],
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
})
