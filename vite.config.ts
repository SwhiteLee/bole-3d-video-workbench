import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 3200 },
  optimizeDeps: {
    include: [
      '@babylonjs/core',
      '@babylonjs/loaders/glTF',
      'mediabunny',
      '@mediabunny/aac-encoder',
      'lucide-react',
    ],
  },
})
