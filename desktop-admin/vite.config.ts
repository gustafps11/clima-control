import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: './',
  resolve: {
    dedupe: ['react', 'react-dom', '@supabase/supabase-js'],
  },
  server: {
    port: 5173,
    fs: {
      allow: ['..'],
    },
  },
});
