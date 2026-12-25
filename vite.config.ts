import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Çıktı tek bir index.html olur: çift tıklayarak ya da itch.io'ya yükleyerek çalışır.
export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  build: { target: 'es2022', assetsInlineLimit: 10_000_000 },
});
