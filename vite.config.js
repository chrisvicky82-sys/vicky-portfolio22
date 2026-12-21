import { defineConfig } from 'vite';
export default defineConfig({ server: { port: 5180, strictPort: true }, preview: { port: 5181 }, build: { target: 'chrome120', chunkSizeWarningLimit: 1200 } });
