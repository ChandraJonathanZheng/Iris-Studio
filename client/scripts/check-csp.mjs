// Fails the Netlify build when an inline <script> in the built HTML is not allowed by the CSP in netlify.toml.
// The browser would block it in production, and it would only show up as a console error there.
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const toml = readFileSync(resolve(root, '../netlify.toml'), 'utf8');
const csp = toml.match(/Content-Security-Policy\s*=\s*"([^"]+)"/)?.[1];
if (!csp) throw new Error('netlify.toml has no Content-Security-Policy header.');

const htmlFiles = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? htmlFiles(join(dir, e.name)) : e.name.endsWith('.html') ? [join(dir, e.name)] : []);

const missing = new Set();
for (const file of htmlFiles(resolve(root, 'dist'))) {
  for (const [, attrs, body] of readFileSync(file, 'utf8').matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) {
    if (/\bsrc=/.test(attrs) || !body.trim()) continue;
    // The browser hashes the script text after parsing, which turns CRLF line endings into LF.
    const text = body.replace(/\r\n?/g, '\n');
    const hash = `'sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}'`;
    if (!csp.includes(hash)) missing.add(hash);
  }
}
if (missing.size) {
  throw new Error(`An inline script changed. Put ${[...missing].join(' ')} in script-src in netlify.toml (and remove the old hash).`);
}
console.log('CSP covers every inline script.');
