import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
  const target = loadEnv(mode, process.cwd(), '').LARAVEL_PROXY_URL || 'http://127.0.0.1:8000';
  const proxy = { '/api': target, '/sanctum': target };
  return { plugins: [react(), tailwindcss()], server: { port: 5173, strictPort: true, proxy }, preview: { proxy } };
});
