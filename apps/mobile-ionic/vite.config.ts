import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 8100, // Ionic's conventional port
    strictPort: true,
    host: true, // reachable from devices on your network (used for live reload in 3C)
  },
});