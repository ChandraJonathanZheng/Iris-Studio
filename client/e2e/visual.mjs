// Visual baseline harness for the Tailwind migration.
// Run:  node e2e/visual.mjs [--update] [--mask-shell] [--only name,…] [--threshold 0.001] [--strict]
// --strict fails on any differing pixel. --update wipes base/*.png first and writes meta.json (maskShell + commit) only after a full set; a check refuses a baseline without it (exit 2).
// Needs a mock preview:  npm run build:mock && npx vite preview --port 4173 --mode mock
import { chromium } from 'playwright';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';
import { mkdirSync, readFileSync, writeFileSync, existsSync, rmSync, readdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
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
const STRICT = flag('--strict');
const THRESHOLD = Number(opt('--threshold', '0.001'));
if (!Number.isFinite(THRESHOLD) || THRESHOLD < 0) die(`--threshold must be a number >= 0, got "${opt('--threshold')}"`);

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '.visual');
const dirs = { base: join(root, 'base'), now: join(root, 'now'), diff: join(root, 'diff') };
for (const d of Object.values(dirs)) mkdirSync(d, { recursive: true });

// The baseline remembers whether the shell was masked: a masked check against an unmasked baseline (or the reverse) would diff every page.
const metaPath = join(dirs.base, 'meta.json');
if (!UPDATE && !existsSync(metaPath)) die('the baseline has no meta.json (an interrupted --update?). Run --update (all shots, no --only) first.');
const baseMeta = existsSync(metaPath) ? JSON.parse(readFileSync(metaPath, 'utf8')) : { maskShell: false };
if (!UPDATE) console.log(`baseline: commit ${baseMeta.commit ?? 'unknown'}, maskShell ${baseMeta.maskShell}`);
if (baseMeta.maskShell !== MASK_SHELL) {
  if (!UPDATE) die(`the baseline was taken ${baseMeta.maskShell ? 'with' : 'without'} --mask-shell, this run ${MASK_SHELL ? 'uses' : 'does not use'} it. Re-run ${baseMeta.maskShell ? 'with' : 'without'} --mask-shell, or refresh the baseline with --update ${MASK_SHELL ? '--mask-shell ' : ''}(all shots, no --only).`);
  if (ONLY) die('cannot change --mask-shell for part of the baseline: run --update without --only');
}
if (UPDATE) { // a full refresh: drop every old shot (and the meta) so a crash cannot leave a half-new baseline that still looks valid
  if (ONLY) die('--update refreshes the whole baseline: run it without --only');
  for (const f of readdirSync(dirs.base)) if (f.endsWith('.png') || f === 'meta.json') rmSync(join(dirs.base, f));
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

const GOTO = { waitUntil: 'domcontentloaded' }; // settle() waits for idle network, images and fonts; the load event can stall on web fonts
const STYLE = `*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important;scroll-behavior:auto!important}`;
const origin = new URL(BASE).origin;

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined });
const jobs = []; // {name, w, file, errs}
const FONT_CHECKS = ['16px "DM Sans"', '16px "Noto Sans TC"', '700 32px "Noto Serif TC"'];
const EXPECTED_400 = new Set(['reset']); // /reset-password?token=x deliberately gets a 400 from the API: the browser logs it as console.error
const LANDING_H1 = '找到屬於'; // the router falls back to Landing for unknown paths: its hero must only show on /

if (ONLY) { const known = new Set(ROUTES.flatMap((r) => r[2].map((x) => x[0]))); const bad = ONLY.filter((n) => !known.has(n)); if (bad.length) die(`unknown route name(s) for --only: ${bad.join(', ')}`); }

async function settle(page, label) {
  const idle = () => page.waitForLoadState('networkidle').catch(() => { throw new Error(`${label}: network never went idle`); });
  await idle();
  // a query can still be loading when the network goes idle (a skeleton was once baselined): never shoot an aria-busy region
  await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 15000 }).catch(() => { throw new Error(`still loading on ${label}`); });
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
  // data pages render after the network goes idle (a 900px baseline of /teacher/payments was a half-rendered page): wait until the height holds still
  let last = -1, still = 0;
  for (let i = 0; i < 50 && still < 4; i++) { const h = await page.evaluate(() => document.documentElement.scrollHeight); still = h === last ? still + 1 : 0; last = h; await page.waitForTimeout(100); }
  if (still < 4) throw new Error(`${label}: page height never settled`);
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
    await ctx.route('**/*', (r) => (r.request().url().startsWith('data:') || r.request().url().startsWith('blob:') || new URL(r.request().url()).origin === origin || /^https:\/\/fonts\.(googleapis|gstatic)\.com$/.test(new URL(r.request().url()).origin) ? r.continue() : r.abort()));
    await ctx.addInitScript((css) => { addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s); }); }, STYLE);
    const page = await ctx.newPage();
    page.setDefaultTimeout(30000);
    let pageErrs = [];
    page.on('pageerror', (e) => pageErrs.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') pageErrs.push(`console.error: ${m.text()}`); });
    if (demo) {
      await page.goto(BASE + '/login', GOTO);
      await page.getByRole('button', { name: demo, exact: true }).click();
      await page.waitForURL((u) => !u.pathname.startsWith('/login'));
    }
    for (const [name, path] of list) {
      pageErrs = [];
      await page.goto(BASE + path, GOTO);
      if (demo && new URL(page.url()).pathname.startsWith('/login')) { // session did not survive a full load: sign in again
        await page.getByRole('button', { name: demo, exact: true }).click();
        await page.waitForURL((u) => !u.pathname.startsWith('/login'));
        await page.goto(BASE + path, GOTO);
      }
      const here = new URL(page.url()).pathname, want = new URL(path, BASE).pathname;
      if (here !== want) throw new Error(`${name}@${w}: expected ${want} but the page is at ${here}`);
      await settle(page, `${name}@${w}`);
      const h1 = await page.locator('h1').first().textContent({ timeout: 1000 }).catch(() => null);
      if (path !== '/' && h1 && h1.includes(LANDING_H1)) throw new Error(`${name}@${w}: the page rendered the fallback Landing (H1 "${h1.trim()}") instead of ${path}`);
      // check() is vacuously true when no @font-face exists (stylesheet blocked), so also require the family to be declared (a lazily-used unicode-range face may not be loaded yet)
      const unloaded = await page.evaluate((f) => f.filter((x) => !document.fonts.check(x) || ![...document.fonts].some((ff) => x.includes(ff.family.replace(/"/g, '')))), FONT_CHECKS);
      if (unloaded.length) die(`fonts not loaded on ${name}@${w}: ${unloaded.join(', ')}. Is the machine offline? Not diffing.`);
      const file = join(UPDATE ? dirs.base : dirs.now, `${name}@${w}.png`);
      await shoot(page, name, w, file);
      jobs.push({ name, w, file, errs: pageErrs.filter((e) => !(EXPECTED_400.has(name) && /status of 400/.test(e))) });
    }
    await ctx.close();
  }
}
await browser.close();

if (!jobs.length) die('no shots were taken');
let failed = 0;
for (const { name, w, file, errs } of jobs.sort((a, b) => a.name.localeCompare(b.name) || a.w - b.w)) {
  const label = `${name}@${w}`;
  if (errs.length) { console.log(`${label}  FAIL  page errors: ${errs.slice(0, 3).join(' | ')}`); failed++; continue; }
  if (UPDATE) { console.log(`${label}  saved`); continue; }
  const basePath = join(dirs.base, `${name}@${w}.png`);
  if (!existsSync(basePath)) { console.log(`${label}  NO BASELINE`); failed++; continue; }
  const a = PNG.sync.read(readFileSync(basePath)), b = PNG.sync.read(readFileSync(file));
  let frac, n = 0;
  if (a.width !== b.width || a.height !== b.height) {
    console.log(`${label}  SIZE MISMATCH  baseline ${a.width}x${a.height}, now ${b.width}x${b.height}  FAIL`); failed++; continue;
  } else {
    const diff = new PNG({ width: a.width, height: a.height });
    n = pixelmatch(a.data, b.data, diff.data, a.width, a.height, { threshold: 0.1 });
    frac = n / (a.width * a.height);
    if (n) writeFileSync(join(dirs.diff, `${label}.png`), PNG.sync.write(diff));
  }
  const bad = frac > THRESHOLD || (STRICT && n > 0);
  if (bad) failed++;
  console.log(`${label}  ${(frac * 100).toFixed(3)}%  ${n}px${bad ? '  FAIL' : ''}`);
}
if (UPDATE && failed) die('--update hit page errors: no meta.json written, the baseline is incomplete');
if (UPDATE) writeFileSync(metaPath, JSON.stringify({ maskShell: MASK_SHELL, commit: execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim() }) + '\n');
console.log(UPDATE ? `${jobs.length} baselines written` : `${jobs.length} shots, ${failed} over ${(THRESHOLD * 100).toFixed(3)}%`);
process.exit(failed ? 1 : 0);
