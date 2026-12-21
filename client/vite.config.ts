import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// In development Vite forwards /api to the .NET API (one origin → the auth cookie just works, no CORS).
// `npm run dev:mock` uses the in-browser mock API instead (src/mocks), so the UI runs without .NET.
export default defineConfig(({ mode }) => {
  // `vite build --mode proto` → the clickable demo in ../docs/demo: iris-studio-demo.html + assets/ (one CSS, one JS)
  // + images/. Relative base and a classic (non-module) script, so it also opens straight from disk (file://).
  // scripts/demo-entry.mjs renames index.html after the build.
  const proto = mode === 'proto';
  return {
    plugins: [react(), tailwindcss()],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    base: proto ? './' : '/',
    server: {
      port: 5173,
      proxy: mode === 'mock' ? undefined : { '/api': 'http://localhost:5080' },
    },
    build: {
      // Production: the .NET app serves the built React files from wwwroot (one deploy, one domain).
      outDir: proto ? '../docs/demo' : mode === 'mock' ? 'dist' : '../server/IrisStudio.Api/wwwroot',
      emptyOutDir: true,
      ...(proto && {
        modulePreload: false,
        cssCodeSplit: false, // one assets/iris-studio-demo.css instead of CSS injected by the JS
        rollupOptions: {
          output: {
            format: 'iife' as const,
            inlineDynamicImports: true,
            entryFileNames: 'assets/iris-studio-demo.js',
            assetFileNames: (a) => (a.names?.[0]?.endsWith('.css') ? 'assets/iris-studio-demo.css' : 'assets/[name][extname]'),
          },
        },
      }),
    },
  };
});
