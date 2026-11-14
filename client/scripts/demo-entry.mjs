// After `vite build --mode proto`: turn ../docs/demo/index.html into iris-studio-demo.html that also works from file://.
// Browsers refuse type="module" scripts and crossorigin loads from file://, so the (IIFE) bundle is loaded as a classic
// deferred script. The service-worker file is dropped: the demo answers /api/* in-page (src/mocks/inline.ts).
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../../docs/demo/', import.meta.url));
let html = readFileSync(dir + 'index.html', 'utf8');
html = html
  .replace(/<script type="module" crossorigin src=/g, '<script defer src=')
  .replace(/<link rel="stylesheet" crossorigin href=/g, '<link rel="stylesheet" href=');
if (/type="module"|<link rel="stylesheet" crossorigin/.test(html)) throw new Error('demo-entry: unexpected script/link tags in index.html');
writeFileSync(dir + 'index.html', html);
renameSync(dir + 'index.html', dir + 'iris-studio-demo.html');
rmSync(dir + 'mockServiceWorker.js', { force: true });
console.log('demo → docs/demo/iris-studio-demo.html');
