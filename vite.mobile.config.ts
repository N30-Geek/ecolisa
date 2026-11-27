import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import fs from 'fs';

// Build léger dédié à Ecolisa Mobile (APK Capacitor / Client LAN)
// Exclut les dépendances lourdes Desktop (recharts, html2pdf, docx, xlsx, etc.)
export default defineConfig({
  base: './',
  publicDir: false,
  plugins: [
    react(),
    {
      name: 'rename-mobile-index',
      closeBundle() {
        const outDir = path.resolve(__dirname, 'dist-mobile');
        const mobileHtml = path.join(outDir, 'mobile.html');
        const indexHtml = path.join(outDir, 'index.html');
        if (fs.existsSync(mobileHtml)) {
          fs.copyFileSync(mobileHtml, indexHtml);
        }
      },
    },
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    outDir: 'dist-mobile',
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: {
      input: path.resolve(__dirname, 'mobile.html'),
      output: {
        manualChunks: {
          'mobile-react': ['react', 'react-dom'],
          'mobile-icons': ['lucide-react'],
        },
      },
    },
  },
});
