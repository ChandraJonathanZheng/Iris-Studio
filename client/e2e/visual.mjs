// Visual baseline harness for the Tailwind migration.
// Run:  node e2e/visual.mjs [--update] [--mask-shell] [--only name,…] [--threshold 0.001]
// Needs a mock preview:  npm run build:mock && npx vite preview --port 4173 --mode mock
import { chromium } from 'playwright';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';
import { mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const BASE = process.env.BASE ?? 'http://localhost:4173';
const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const die = (m) => { console.error(`visual: ${m}`); process.exit(2); };
const opt = (n, d) => { const i = args.indexOf(n); if (i < 0) return d; const v = args[i + 1]; if (v === undefined || v.startsWith('--')) die(`${n} needs a value`); return v; };
const UPDATE = flag('--update');
const MASK_SHELL = flag('--mask-shell');
const ONLY = opt('--only', '') ? opt('--only').split(',').map((s) => s.trim()).filter(Boolean) : null;
const THRESHOLD = Number(opt('--threshold', '0.001'));
if (!Number.isFinite(THRESHOLD) || THRESHOLD < 0) die(`--threshold must be a number >= 0, got "${opt('--threshold')}"`);

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '.visual');
const dirs = { base: join(root, 'base'), now: join(root, 'now'), diff: join(root, 'diff') };
for (const d of Object.values(dirs)) mkdirSync(d, { recursive: true });

// The baseline remembers whether the shell was masked: a masked check against an unmasked baseline (or the reverse) would diff every page.
const metaPath = join(dirs.base, 'meta.json');
const baseMeta = existsSync(metaPath) ? JSON.parse(readFileSync(metaPath, 'utf8')) : { maskShell: false }; // baselines from before this file existed were unmasked
if (baseMeta.maskShell !== MASK_SHELL) {
  if (!UPDATE) die(`the baseline was taken ${baseMeta.maskShell ? 'with' : 'without'} --mask-shell, this run ${MASK_SHELL ? 'uses' : 'does not use'} it. Re-run ${baseMeta.maskShell ? 'with' : 'without'} --mask-shell, or refresh the baseline with --update ${MASK_SHELL ? '--mask-shell ' : ''}(all shots, no --only).`);
  if (ONLY) die('cannot change --mask-shell for part of the baseline: run --update without --only');
}
if (!UPDATE) for (const k of ['now', 'diff']) { rmSync(dirs[k], { recursive: true, force: true }); mkdirSync(dirs[k], { recursive: true }); }

const ROUTES = [
  ['public', null, [['landing', '/'], ['login', '/login'], ['register', '/register'], ['forgot', '/forgot-password'], ['reset', '/reset-password?token=x'], ['consult', '/consult'], ['legal', '/legal/terms']]],
  ['student', '學生 王小明', [['student-home', '/app'], ['book', '/app/book'], ['s-calendar', '/app/calendar'], ['quota', '/app/quota'], ['alerts', '/app/alerts'], ['profile', '/app/profile']]],
  ['teacher', '老師 Iris', [['t-home', '/teacher'], ['t-calendar', '/teacher/calendar'], ['students', '/teacher/students'], ['student-detail', '/teacher/students/s3'],
    ['requests', '/teacher/requests'], ['payments', '/teacher/payments'], ['consults', '/teacher/consults'], ['more', '/teacher/more'],
    ['availability', '/teacher/availability'], ['reels', '/teacher/reels'], ['t-profile', '/teacher/profile'], ['privacy', '/teacher/privacy-requests']]],
];
const VIEWPORTS = [[390, 844], [1440, 900], [320, 640]];
const SMALL_ONLY = new Set(['login', 'register', 'student-home']); // the 320 shots

const STYLE = `*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important;scroll-behavior:auto!important}`;
const origin = new URL(BASE).origin;

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined });
const jobs = []; // {name, w, file}

if (ONLY) { const known = new Set(ROUTES.flatMap((r) => r[2].map((x) => x[0]))); const bad = ONLY.filter((n) => !known.has(n)); if (bad.length) die(`unknown route name(s) for --only: ${bad.join(', ')}`); }

async function settle(page, label) {
  const idle = () => page.waitForLoadState('networkidle').catch(() => { throw new Error(`${label}: network never went idle`); });
  await idle();
  // trigger lazy images, then wait until every image has finished
  const stuck = await page.evaluate(async () => {
    const h = document.documentElement.scrollHeight;
    for (let y = 0; y < h; y += innerHeight / 2) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); }
    scrollTo(0, 0);
    for (const img of document.images) img.loading = 'eager';
    await Promise.all([...document.images].map((i) => i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; setTimeout(r, 5000); })));
    await document.fonts.ready;
    return [...document.images].filter((i) => !i.complete).map((i) => i.currentSrc || i.src);
  });
  if (stuck.length) throw new Error(`${label}: images did not load: ${stuck.join(', ')}`);
  await idle();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(150);
}

async function shoot(page, name, w, file) {
  if (MASK_SHELL) {
    await page.addStyleTag({ content: '[data-shell]{visibility:hidden!important}' });
  }
  await page.screenshot({ path: file, fullPage: true, animations: 'disabled', caret: 'hide' });
}

for (const [w, h] of VIEWPORTS) {
  for (const [group, demo, routes] of ROUTES) {
    const list = routes.filter(([n]) => (w !== 320 || SMALL_ONLY.has(n)) && (!ONLY || ONLY.includes(n)));
    if (!list.length) continue;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 900, isMobile: false, reducedMotion: 'reduce', deviceScaleFactor: 1, locale: 'zh-TW', timezoneId: 'Asia/Taipei' });
    await ctx.clock.setFixedTime(new Date('2026-12-20T14:00:00+08:00'));
    await ctx.route('**/*', (r) => (r.request().url().startsWith('data:') || r.request().url().startsWith('blob:') || new URL(r.request().url()).origin === origin ? r.continue() : r.abort()));
    await ctx.addInitScript((css) => { addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s); }); }, STYLE);
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    if (demo) {
      await page.goto(BASE + '/login');
      await page.getByRole('button', { name: demo, exact: true }).click();
      await page.waitForURL((u) => !u.pathname.startsWith('/login'));
    }
    for (const [name, path] of list) {
      await page.goto(BASE + path);
      if (demo && new URL(page.url()).pathname.startsWith('/login')) { // session did not survive a full load: sign in again
        await page.getByRole('button', { name: demo, exact: true }).click();
        await page.waitForURL((u) => !u.pathname.startsWith('/login'));
        await page.goto(BASE + path);
      }
      const here = new URL(page.url()).pathname, want = new URL(path, BASE).pathname;
      if (here !== want) throw new Error(`${name}@${w}: expected ${want} but the page is at ${here}`);
      await settle(page, `${name}@${w}`);
      const file = join(UPDATE ? dirs.base : dirs.now, `${name}@${w}.png`);
      await shoot(page, name, w, file);
      jobs.push({ name, w, file });
    }
    await ctx.close();
  }
}
await browser.close();

if (!jobs.length) die('no shots were taken');
let failed = 0;
for (const { name, w, file } of jobs.sort((a, b) => a.name.localeCompare(b.name) || a.w - b.w)) {
  const label = `${name}@${w}`;
  if (UPDATE) { console.log(`${label}  saved`); continue; }
  const basePath = join(dirs.base, `${name}@${w}.png`);
  if (!existsSync(basePath)) { console.log(`${label}  NO BASELINE`); failed++; continue; }
  const a = PNG.sync.read(readFileSync(basePath)), b = PNG.sync.read(readFileSync(file));
  let frac;
  if (a.width !== b.width || a.height !== b.height) frac = 1;
  else {
    const diff = new PNG({ width: a.width, height: a.height });
    const n = pixelmatch(a.data, b.data, diff.data, a.width, a.height, { threshold: 0.1 });
    frac = n / (a.width * a.height);
    if (n) writeFileSync(join(dirs.diff, `${label}.png`), PNG.sync.write(diff));
  }
  const bad = frac > THRESHOLD;
  if (bad) failed++;
  console.log(`${label}  ${(frac * 100).toFixed(3)}%${bad ? '  FAIL' : ''}`);
}
if (UPDATE) writeFileSync(metaPath, JSON.stringify({ maskShell: MASK_SHELL }) + '\n');
console.log(UPDATE ? `${jobs.length} baselines written` : `${jobs.length} shots, ${failed} over ${(THRESHOLD * 100).toFixed(3)}%`);
process.exit(failed ? 1 : 0);
