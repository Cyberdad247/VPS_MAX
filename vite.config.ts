import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: [
        { find: '@', replacement: path.resolve(__dirname, '.') },
        { find: /^three\/webgpu$/, replacement: path.resolve(__dirname, 'node_modules/three/build/three.webgpu.js') },
        { find: /^three\/examples\/jsm\/(.*)/, replacement: path.resolve(__dirname, 'node_modules/three/examples/jsm/$1') },
        { find: /^three$/, replacement: path.resolve(__dirname, 'node_modules/three/build/three.module.js') },
      ],
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return;
            if (id.includes('/three/')) return 'vendor-three';
            if (id.includes('/firebase/') || id.includes('/@firebase/')) return 'vendor-firebase';
            if (id.includes('/gsap/')) return 'vendor-gsap';
            if (id.includes('/@google/genai/')) return 'vendor-genai-webrtc';
            if (id.includes('/lucide-react/')) return 'vendor-icons';
            return 'vendor-core';
          },
        },
      },
    },
    optimizeDeps: {
      entries: ['index.html'],
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      hmr: false,
      watch:
        process.env.DISABLE_HMR === 'true'
          ? null
          : {
              ignored: ['**/apps/**', '**/prototypes/**', '**/docs/**', '**/dist/**'],
            },
    },
  };
});
