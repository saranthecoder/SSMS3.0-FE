import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/uploads': {
        target: 'http://localhost:3000',
        changeOrigin: true
      }
    }
  },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src')
    }
  },
  build: {
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('/react-router') || id.includes('/scheduler/')) {
              return 'vendor-react';
            }
            if (id.includes('@vladmandic/face-api')) {
              return 'vendor-faceapi';
            }
            if (id.includes('/three/') || id.includes('@react-three')) {
              return 'vendor-three';
            }
            if (id.includes('jspdf')) {
              return 'vendor-pdf';
            }
            if (id.includes('recharts') || id.includes('/d3-') || id.includes('victory-vendor')) {
              return 'vendor-charts';
            }
            if (id.includes('quill')) {
              return 'vendor-quill';
            }
            if (id.includes('xlsx')) {
              return 'vendor-xlsx';
            }
            if (id.includes('lucide-react')) {
              return 'vendor-lucide';
            }
            if (id.includes('sweetalert2')) {
              return 'vendor-swal';
            }
            if (id.includes('socket.io-client') || id.includes('engine.io-client')) {
              return 'vendor-socket';
            }
            return 'vendor';
          }
        }
      }
    },
    chunkSizeWarningLimit: 900,
    cssCodeSplit: true
  }
})
