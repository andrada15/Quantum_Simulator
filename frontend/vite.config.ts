import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// /api goes to the optional account server (backend/app.py on port 8000), so cookies stay same-origin.
const proxy = { '/api': 'http://localhost:8000' };

export default defineConfig({
  plugins: [react()],
  server: { proxy },
  preview: { proxy },
});
