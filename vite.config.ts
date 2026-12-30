import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Requests to /api go to the FastAPI backend on port 8000 (the "/api" part is removed on the way).
// Because the browser only ever talks to port 5173, one forwarded link is enough to use the whole site from a phone.
const backend = {
  '/api': {
    target: 'http://127.0.0.1:8000',
    changeOrigin: true,
    rewrite: (path: string) => path.replace(/^\/api/, ''),
  },
};

// Tunnel addresses the site may be opened from (VS Code port forwarding, Cloudflare, ngrok).
const tunnelHosts = ['.devtunnels.ms', '.trycloudflare.com', '.ngrok-free.app', '.ngrok.app'];

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  // lucide-react is no longer excluded here: excluded, it loaded ~1,440 separate icon files in dev mode,
  // which the phone tunnel refused (too many requests), leaving a blank page.
  server: {
    port: 5173,
    allowedHosts: tunnelHosts,
    proxy: backend,
  },
  preview: {
    port: 5173,
    allowedHosts: tunnelHosts,
    proxy: backend,
  },
});
