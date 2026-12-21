import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Unit tests live next to the code. e2e/*.mjs are standalone Playwright scripts and are never collected.
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
