import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Compatible 100 % GitHub Pages (/site-web-jdr/), domaine personnalisé et aperçu local ./
export default defineConfig({
  plugins: [react()],
  base: process.env.VITE_BASE_PATH || './',
});
