import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// GitHub Pages sirve el sitio en https://<usuario>.github.io/Seguimiento-2.0/
export default defineConfig({
  base: '/Seguimiento-2.0/',
  plugins: [react()],
  server: {
    // Solo en desarrollo local: permite abrir ../data (ignorada por git) para probar con ficheros reales.
    fs: { allow: ['.', '../data'] },
  },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
})
