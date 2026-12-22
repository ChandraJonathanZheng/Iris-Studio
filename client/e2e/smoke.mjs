// End-to-end checks for the UI (12 Nov 2026 demo design), against the mock build.
// Run:  npm run build:mock && npx vite preview --port 4173 --mode mock &  then  node e2e/smoke.mjs
// (or point BASE at `npm run dev:mock`). The mock keeps its data in memory: a full page load resets it,
// so flows that need earlier changes stay inside the SPA (client-side navigation).
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const BASE = process.env.BASE ?? 'http://localhost:4173';
const axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const results = [];
const check = async (name, fn) => {
  try { await fn(); results.push(['PASS', name]); } catch (e) { results.push(['FAIL', name, e.message.split('\n').slice(0, 3).join(' ')]); }
};
const assert = (c, m) => { if (!c) throw new Error(m); };

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined });
const errors = [];
const newCtx = async (opts, fonts = false) => {
  const ctx = await browser.newContext(opts);
  if (!fonts) await ctx.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, (r) => r.abort());
  return ctx;
};
/** Web fonts are aborted by default (a slow CDN made goto time out); only the gallery check that asserts the serif face keeps them. */
async function newPage(viewport = { width: 390, height: 844 }, { fonts = false } = {}) {
  const ctx = await newCtx({ viewport, hasTouch: viewport.width < 900 }, fonts);
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  p.on('pageerror', (e) => errors.push(e.message));
  return p;
}
/** The one navigation helper: waits for DOMContentLoaded only (never the load event, which web fonts and images can stall). */
const go = (p, path) => p.goto(BASE + path, { waitUntil: 'domcontentloaded' });
const me = (p) => p.evaluate(() => fetch('/api/me').then((r) => r.json()));
/** demo accounts on the login page: 學生 王小明 · 新學生（等待確認） · 老師 Iris */
const login = async (p, name, url) => { await go(p, '/login'); await p.getByRole('button', { name, exact: true }).click(); await p.waitForURL(url); };
/** client-side navigation: keeps the in-memory mock data */
const spaGo = (p, path) => p.evaluate((to) => { history.pushState({}, '', to); dispatchEvent(new PopStateEvent('popstate')); }, path);
const signInAs = (p, as) => p.evaluate((who) => fetch('/api/auth/line/mock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ as: who }) }).then((r) => r.status), as);
const axe = async (p, label, selector = null) => {
  // axe measures colours at the instant it runs: wait for page-swap / entrance animations to finish (a mid-fade background gave color-contrast 4.43 on /teacher in ~2 of 10 runs)
  await p.waitForFunction(() => document.getAnimations().every((x) => x.effect?.getComputedTiming().iterations === Infinity || x.playState !== 'running'));
  await p.addScriptTag({ content: axeSource });
  const r = await p.evaluate((selector) => window.axe.run(selector ?? document, { runOnly: ['wcag2a', 'wcag2aa'] }), selector);
  const v = r.violations.filter((x) => x.impact === 'serious' || x.impact === 'critical');
  assert(v.length === 0, `${label}: ${v.map((x) => `${x.id}(${x.nodes.length}) ${x.nodes[0].html.slice(0, 120)}`).join(', ')}`);
};
/** Sign out through the UI (clears the cached account) and back in from the login page — the SPA keeps the mock data. */
const switchUser = async (p, signIn) => {
  await p.getByRole('button', { name: '登出', exact: true }).first().click();
  await p.waitForURL((u) => new URL(u).pathname === '/');
  await p.locator('.lp-bar').getByRole('link', { name: '登入' }).click();
  await p.waitForURL('**/login');
  await signIn();
};
const toastUndo = (p) => p.locator('[data-toast]').getByRole('button', { name: '復原' });

/* ---------- public ---------- */
{
  const p = await newPage();
  await check('landing: hero headline, 登入 + 免費諮詢 in the header, no horizontal scroll', async () => {
    await go(p, '/');
    await p.getByRole('heading', { name: /找到屬於\s*你的聲音/ }).waitFor();
    assert(await p.locator('.lp-bar').getByRole('link', { name: '登入' }).isVisible(), '登入 missing');
    assert(await p.locator('.lp-bar').getByRole('link', { name: /免費諮詢/ }).isVisible(), 'CTA missing');
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'horizontal overflow');
  });
  await check('landing: axe', async () => axe(p, 'landing'));
  await check('consult: button explains what is missing, then thank-you repeats channel + time', async () => {
    await go(p, '/consult');
    assert(await p.getByRole('button', { name: '先填寫資訊喔！' }).isDisabled(), 'submit must wait for the form');
    await p.getByLabel(/^名字/).fill('測試');
    await p.locator('#cc').fill('test_line');
    await p.getByRole('radio', { name: '週末' }).click();
    await p.getByRole('button', { name: '和 Iris 聊聊' }).click();
    await p.getByRole('heading', { name: '訊息已送出，謝謝你。' }).waitFor();
    const t = await p.locator('.cs-sent').innerText();
    assert(t.includes('週末') && t.includes('LINE'), 'thank-you content');
  });
  await check('login: empty submit shows errors under the boxes; wrong password one generic error', async () => {
    await go(p, '/login');
    await p.getByRole('button', { name: '登入', exact: true }).click();
    await p.getByText('請輸入 Email').waitFor();
    await p.getByText('請輸入密碼').waitFor();
    await p.getByLabel('Email').fill('xiaoming@demo.local');
    await p.getByLabel('密碼', { exact: true }).fill('wrongpass1');
    await p.getByRole('button', { name: '登入', exact: true }).click();
    await p.getByRole('alert').filter({ hasText: /不正確/ }).waitFor();
  });
  await check('register: required fields, live password checklist', async () => {
    await go(p, '/register');
    await p.getByRole('button', { name: '建立帳號', exact: true }).click();
    await p.getByText('Email 不能空白。').waitFor();
    await p.getByText('姓名不能空白。').waitFor();
    await p.locator('#rw').fill('sing2026');
    assert((await p.locator('#pw-rules li[data-state=ok]').count()) === 3, 'checklist should mark 8 chars, lower case, digit');
    await p.locator('#rw').fill('Sing2026');
    assert((await p.locator('#pw-rules li[data-state=ok]').count()) === 4, 'all four rules');
  });
  await check('auth: no sideways scroll at 320', async () => {
    const q = await newPage({ width: 320, height: 640 });
    try {
      for (const path of ['/login', '/register']) {
        await go(q, path);
        await q.locator('main').first().waitFor();
        const w = await q.evaluate(() => document.documentElement.scrollWidth);
        assert(w <= 320, `${path} scrollWidth ${w} > 320`);
      }
    } finally { await q.context().close(); }
  });
  await check('auth: focus ring', async () => {
    await go(p, '/login');
    await p.locator('#em').waitFor();
    await p.evaluate(() => document.activeElement?.blur());
    let hit = null;
    for (let i = 0; i < 14 && !hit; i++) {
      await p.keyboard.press('Tab');
      hit = await p.evaluate(() => { const e = document.activeElement; if (!(e instanceof HTMLButtonElement) || e.type !== 'submit') return null; const c = getComputedStyle(e); return { w: parseFloat(c.outlineWidth), s: c.outlineStyle, c: c.outlineColor }; });
    }
    assert(hit && hit.s !== 'none' && hit.w >= 2 && hit.c === 'rgb(36, 69, 47)', '登入 button focus ring: ' + JSON.stringify(hit));
  });
  await check('忘記密碼 → link → 設定新密碼 → back to login with 密碼已更新', async () => {
    await go(p, '/forgot-password');
    await p.getByLabel(/^Email/).fill('xiaoming@demo.local');
    await p.getByRole('button', { name: '寄送重設連結' }).click();
    await p.getByRole('heading', { name: '請到信箱收信' }).waitFor();
    await p.getByRole('link', { name: '（示範）打開信中的連結' }).click();
    await p.getByRole('heading', { name: '設定新密碼' }).waitFor();
    await p.locator('#rp1').fill('short');
    await p.locator('#rp2').fill('short');
    await p.getByRole('button', { name: '確認', exact: true }).click();
    await p.getByText('密碼還不符合下面的條件。').waitFor();
    await p.locator('#rp1').fill('Sing2026new');
    await p.locator('#rp2').fill('Sing2026new');
    await p.getByRole('button', { name: '確認', exact: true }).click();
    await p.waitForURL('**/login');
    await p.getByText('密碼已更新，請用新密碼登入。').waitFor();
  });
  await check('reset link that is not valid shows 連結已失效', async () => {
    await go(p, '/reset-password?token=nope');
    await p.getByRole('heading', { name: '連結已失效' }).waitFor();
  });
  await check('old verify link falls back to the landing page', async () => {
    await go(p, '/verify-email?token=x');
    await p.locator('.lp-bar').getByRole('link', { name: '登入' }).waitFor({ state: 'visible' });
  });
  await check('old unsubscribe link falls back to the landing page', async () => {
    await go(p, '/unsubscribe?t=x');
    await p.locator('.lp-bar').getByRole('link', { name: '登入' }).waitFor({ state: 'visible' });
  });
  await check('login: unauthenticated /app goes to /login', async () => {
    const q = await newPage(); await go(q, '/app'); await q.waitForURL('**/login'); await q.context().close();
  });
  await p.context().close();
}

/* ---------- student ---------- */
{
  const p = await newPage();
  await login(p, '學生 王小明', '**/app');
  await check('student home: proposal card on top, quota card', async () => {
    await p.getByRole('heading', { name: /想調整上課時間/ }).waitFor();
    await p.getByText('我的額度').waitFor();
    assert(await p.getByRole('button', { name: '保留原時間' }).isVisible(), 'decline button');
  });
  await check('student: accept proposal removes the card', async () => {
    await p.getByRole('button', { name: '接受新時間' }).click();
    await p.getByRole('heading', { name: /想調整上課時間/ }).waitFor({ state: 'detached' });
  });
  await check('student home: axe', async () => axe(p, 'student home'));
  await check('book: pick slot, confirm sheet, success, credit used', async () => {
    const before = (await me(p)).credits;
    await go(p, '/app/book');
    assert(await p.getByRole('button', { name: '請選擇時段' }).isDisabled(), 'CTA must be disabled before a pick');
    await p.locator('.chips .chip:not([disabled])').first().click();
    await p.locator('.sticky-cta').getByRole('button', { name: '確認預約' }).click();
    const d = p.getByRole('dialog'); await d.waitFor();
    await d.getByRole('button', { name: '確認預約' }).click();
    await p.getByText('預約成功').waitFor();
    assert((await me(p)).credits === before - 1, 'credit not deducted');
  });
  await check('back gesture closes a sheet instead of leaving the page', async () => {
    await go(p, '/app/book');
    await p.locator('.chips .chip:not([disabled])').first().click();
    await p.locator('.sticky-cta').getByRole('button', { name: '確認預約' }).click();
    await p.getByRole('dialog').waitFor();
    await p.goBack();
    await p.getByRole('dialog').waitFor({ state: 'detached' });
    assert(p.url().includes('/app/book') && !p.url().includes('confirm'), p.url());
  });
  await check('sheet: keyboard open puts focus inside, traps Tab, Escape and 關閉 return focus to the opener', async () => {
    await go(p, '/app');
    const opener = p.getByRole('link', { name: /^取消預約：/ }).first();
    await opener.waitFor();
    const isOpener = () => opener.evaluate((e) => e === document.activeElement);
    await opener.focus();
    await p.keyboard.press('Enter');
    const d = p.getByRole('dialog'); await d.waitFor();
    await p.waitForTimeout(700);
    assert(await p.evaluate(() => !!document.activeElement?.closest('[role=dialog]')), 'focus did not move into the sheet');
    for (let i = 0; i < 8; i++) { await p.keyboard.press('Tab'); assert(await p.evaluate(() => !!document.activeElement?.closest('[role=dialog]')), `Tab ${i + 1} left the sheet`); }
    await p.keyboard.press('Escape');
    await d.waitFor({ state: 'detached' });
    assert(new URL(p.url()).pathname === '/app', 'Escape should return to the parent URL, got ' + p.url());
    await p.waitForTimeout(100);
    assert(await isOpener(), 'Escape should return focus to the opener');
    await p.keyboard.press('Enter');
    await d.waitFor(); await p.waitForTimeout(700);
    await d.getByRole('button', { name: '關閉' }).click();
    await d.waitFor({ state: 'detached' });
    await p.waitForTimeout(100);
    assert(await isOpener(), '關閉 should return focus to the opener');
  });
  await check('sheet: short content does not scroll into blank space, text is selectable', async () => {
    await go(p, '/app');
    await p.getByRole('link', { name: /^取消預約：/ }).first().click();
    const d = p.getByRole('dialog'); await d.waitFor(); await p.waitForTimeout(700);
    const m = await d.evaluate((e) => ({ sh: e.scrollHeight, ch: e.clientHeight, us: getComputedStyle(e).userSelect }));
    assert(m.sh <= m.ch + 1, `sheet scrolls into blank space: scrollHeight ${m.sh} > clientHeight ${m.ch}`);
    assert(m.us !== 'none', 'user-select is none on the sheet');
    await p.keyboard.press('Escape'); await d.waitFor({ state: 'detached' });
  });
  await check('cancel: sheet states refund rule, cancels, offers 復原', async () => {
    await go(p, '/app');
    await p.getByRole('link', { name: /^取消預約：/ }).click();
    const d = p.getByRole('dialog'); await d.waitFor();
    assert(/堂數會退回|堂數不會退回/.test(await d.innerText()), 'refund policy missing');
    await d.getByRole('button', { name: /^取消 .+ 的課$/ }).click();
    await toastUndo(p).waitFor();
  });
  await check('more menu: Escape closes and returns focus', async () => {
    await go(p, '/app');
    await p.waitForURL('**/app');
    const more = p.locator('nav').getByRole('button', { name: '更多' });
    await more.click();
    await p.getByRole('menu').waitFor();
    await p.keyboard.press('Escape');
    await p.getByRole('menu').waitFor({ state: 'detached' });
    assert(await more.evaluate((e) => e === document.activeElement), 'focus should return to the 更多 button');
  });
  await check('more menu: one tap on 首頁 navigates and closes the menu', async () => {
    await go(p, '/app/calendar');
    await p.waitForURL('**/app/calendar');
    await p.locator('nav').getByRole('button', { name: '更多' }).click();
    await p.getByRole('menu').waitFor();
    await p.locator('[data-shell=bottom]').getByRole('link', { name: '首頁' }).click({ timeout: 3000 });
    await p.waitForURL((u) => new URL(u).pathname === '/app');
    await p.getByRole('menu').waitFor({ state: 'detached' });
  });
  await check('回報: dialog states +1 堂 and 取消費 first; 返回 sends nothing; 確定 → 待審核; 撤回', async () => {
    await go(p, '/app/calendar');
    await p.getByRole('tab', { name: '列表' }).click();
    await p.getByRole('button', { name: '過去' }).click();
    const sent = [];
    p.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/reports')) sent.push(r.url()); });
    await p.getByRole('button', { name: /^回報 / }).first().click();
    const dlg = p.locator('dialog.rpt[open]'); await dlg.waitFor();
    const text = await dlg.innerText();
    assert(text.includes('要申請取消這堂課嗎？') && text.includes('1 堂') && text.includes('NT$ 500'), 'effect line missing');
    await dlg.getByRole('button', { name: '返回' }).click();
    await dlg.waitFor({ state: 'detached' });
    assert(sent.length === 0, '返回 must not send a report');
    await p.getByRole('button', { name: /^回報 / }).first().click();
    await p.locator('dialog.rpt[open]').getByRole('button', { name: '確定' }).click();
    await p.getByText('已送出回報，老師確認後會通知你').waitFor();
    await p.locator('[data-tone]', { hasText: '待審核' }).first().waitFor();
    await p.getByRole('button', { name: '撤回' }).first().click();
    await p.getByText('已撤回回報').waitFor();
  });
  await check('quota: no 單堂課 package', async () => {
    await go(p, '/app/quota');
    await p.getByText('匯款帳號').waitFor();
    await p.getByRole('radio', { name: /^4 堂/ }).waitFor();
    assert(await p.getByRole('radio', { name: /單堂課/ }).count() === 0, '單堂課 must not be offered');
  });
  await check('calendar, alerts, profile: axe is clean', async () => {
    for (const path of ['/app/calendar', '/app/alerts', '/app/profile']) { await go(p, path); await p.waitForTimeout(400); await axe(p, path); }
  });
  await check('profile: no Email 通知 section', async () => {
    await go(p, '/app/profile');
    await p.getByRole('heading', { name: '個人資料' }).first().waitFor();
    assert(await p.getByText('Email 通知').count() === 0, 'Email 通知 card must be gone');
  });
  await p.context().close();
}

/* ---------- teacher (desktop) ---------- */
{
  const p = await newPage({ width: 1280, height: 900 });
  await login(p, '老師 Iris', '**/teacher');
  await check('teacher home: 今日待辦 tiles and today list', async () => {
    await p.getByRole('heading', { name: '今天的課' }).waitFor();
    for (const t of ['學生申請', '待確認收據', '新學生', '諮詢']) await p.locator('.kpi2 .kpi2-t', { hasText: t }).first().waitFor();
    assert((await p.locator('.kpi2 .kpi2-d').first().innerText()).includes('回報 1'), '學生申請 card counts 回報');
    assert(await p.locator('.kpi2 a').count() === 4, 'the → is the only link on each card');
    assert(/^(\d+ 項待處理|都處理好了)$/.test(await p.locator('.th-todo2-count').innerText()), 'plain-text summary');
    await p.getByRole('heading', { name: '最近付款記錄' }).waitFor();
  });
  await check('課堂筆記: a past lesson in 行事曆 → text note → saved, icon filled; empty text is refused', async () => {
    await spaGo(p, '/teacher/calendar');
    const y = await p.evaluate(() => { const d = new Date(Date.now() - 864e5); const s = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(d); return [Number(s.slice(5, 7)), Number(s.slice(8, 10))]; });
    await p.locator(`.tc-grid button[aria-label^="${y[0]}月${y[1]}日"]`).first().click();
    const btn = p.getByRole('button', { name: /的課堂筆記$/ }).first(); await btn.click();
    const d = p.locator('dialog.ln-dlg[open]'); await d.waitFor();
    await d.getByRole('button', { name: '儲存筆記' }).click();
    await d.getByText('請輸入筆記內容。').waitFor();
    await d.getByRole('textbox', { name: '筆記內容' }).fill('今天練了換聲區');
    await d.getByRole('button', { name: '儲存筆記' }).click();
    await p.locator('[data-toast]', { hasText: '的課堂筆記' }).waitFor();
    await d.waitFor({ state: 'detached' });
    await p.getByRole('button', { name: /的課堂筆記（已有筆記）$/ }).first().waitFor();
  });
  await check('teacher: sidebar visible, bottom bar hidden at 1280px', async () => {
    assert(await p.locator('[data-shell=side]').isVisible() && !(await p.locator('[data-shell=bottom]').isVisible()), 'nav mode');
  });
  await check('⌘K: type 行事曆 + Enter navigates', async () => {
    await go(p, '/teacher');
    await p.locator('[data-shell=side]').waitFor();
    await p.waitForTimeout(500);
    await p.keyboard.press('Control+k');
    await p.getByPlaceholder('搜尋畫面、學生或動作…').fill('行事曆');
    await p.keyboard.press('Enter');
    await p.waitForURL('**/teacher/calendar');
  });
  await check('Ctrl+K opens the command menu and navigates', async () => {
    await p.keyboard.press('Control+k');
    await p.getByPlaceholder('搜尋畫面、學生或動作…').fill('付款');
    await p.keyboard.press('Enter');
    await p.waitForURL('**/teacher/payments');
  });
  await check('payments: receipt modal needs the 我已核對 tick; reject needs a reason', async () => {
    await p.getByRole('button', { name: '審核收據' }).first().click();
    const d = p.locator('dialog.rcpt[open]'); await d.waitFor();
    assert(await d.getByRole('button', { name: /^確認，加/ }).isDisabled(), 'confirm must wait for the tick');
    await d.getByRole('checkbox').check();
    assert(await d.getByRole('button', { name: /^確認，加/ }).isEnabled(), 'confirm enabled after tick');
    await d.getByRole('link', { name: '退回' }).click();
    const sheet = p.getByRole('dialog', { name: /^退回.+的收據$/ }); await sheet.waitFor();
    assert(await sheet.getByRole('button', { name: '退回並通知學生' }).isDisabled(), 'must require reason');
  });
  await check('payments: 收據審核 card (two panels, Taipei stamp); confirm waits for the server, then toast with 復原', async () => {
    await go(p, '/teacher/payments');
    const card = p.locator('article.pc.is-pending').first(); await card.waitFor();
    const t = await card.innerText();
    assert(t.includes('購買課堂') && t.includes('付款金額') && /\d{4}-\d{2}-\d{2} \d{2}:\d{2} 上傳/.test(t), t);
    assert(!t.includes('請先核對收據'), 'old bottom status removed');
    await card.getByRole('button', { name: '審核收據' }).click();
    const d = p.locator('dialog.rcpt[open]'); await d.waitFor();
    await d.getByRole('checkbox').check();
    await d.getByRole('button', { name: /^確認，加/ }).click();
    await p.locator('[data-toast]', { hasText: '已確認收據' }).waitFor();
    await d.waitFor({ state: 'detached' });
  });
  await check('requests: 改時間 — before→after cards, 時段衝突 only in the pill tooltip, approved card stays', async () => {
    await go(p, '/teacher/requests');
    const conflict = p.locator('article.rs.is-conflict').first(); await conflict.waitFor();
    assert(await conflict.getByRole('button', { name: /同意改期/ }).count() === 0, 'no 同意改期 on a conflict');
    assert(!(await conflict.innerText()).includes('新時段已有其他預約'), 'explanation only in the tooltip');
    await conflict.locator('.rs-pill.is-btn').click();
    await p.locator('.rs-tip.is-open', { hasText: '新時段已有其他預約' }).waitFor();
    await p.keyboard.press('Escape');
    const free = p.locator('article.rs.is-available').first();
    const name = await free.locator('.rs-name').innerText();
    await free.getByRole('button', { name: /同意改期/ }).click();
    await toastUndo(p).waitFor();
    const done = p.locator('article.rs.is-approved', { hasText: name }); await done.waitFor();
    assert(await done.locator('.rs-foot').count() === 0, 'decided card has no buttons');
  });
  await check('requests: 回報 tab — approve (+1 堂, 取消費) with 復原; 婉拒 needs a reason', async () => {
    await go(p, '/teacher/requests?tab=reports');
    const card = p.locator('.rq', { hasText: '林佳穎' }); await card.waitFor();
    assert((await card.innerText()).includes('NT$ 500'), 'effect line with fee');
    await card.getByRole('link', { name: '婉拒' }).click();
    const sheet = p.getByRole('dialog', { name: /的回報$/ }); await sheet.waitFor();
    assert(await sheet.getByRole('button', { name: '婉拒並通知學生' }).isDisabled(), 'decline needs a reason');
    await sheet.getByRole('button', { name: '返回' }).click();
    await sheet.waitFor({ state: 'detached' });
    await card.getByRole('button', { name: '同意' }).click();
    await toastUndo(p).waitFor();
    await card.waitFor({ state: 'detached' });
  });
  await check('取消費: the approved report shows on 林佳穎\'s 堂數與付款 and is added to the amount', async () => {
    try {
      await switchUser(p, async () => {
        await p.getByLabel('Email').fill('jiaying@demo.local');
        await p.getByLabel('密碼', { exact: true }).fill('demo1234');
        await p.getByRole('button', { name: '登入', exact: true }).click();
        await p.waitForURL('**/app');
      });
      await spaGo(p, '/app/quota');
      const due = p.locator('.fee-due'); await due.waitFor();
      const t = await due.innerText();
      assert(t.includes('未付取消費 NT$ 500') && /= NT\$ \d/.test(t), t);
    } finally {
      assert(await signInAs(p, 't1') === 200, 'back to Iris');
    }
  });
  await check('students: search filters; detail offers 通知學生繳學費', async () => {
    await go(p, '/teacher/students');
    await p.getByLabel('搜尋學生').fill('小明');
    await p.getByRole('link', { name: /王小明/ }).click();
    await p.getByRole('link', { name: '通知學生繳學費' }).waitFor();
  });
  await check('adjust credits: reason required before saving; the toast has no 復原', async () => {
    await go(p, '/teacher/students/s1/adjust');
    const d = p.getByRole('dialog', { name: '調整堂數' }); await d.waitFor();
    assert(await d.getByRole('button', { name: '儲存調整' }).isDisabled(), 'reason required');
    await d.getByRole('radio', { name: '補課' }).click();
    assert(await d.getByRole('button', { name: '儲存調整' }).isEnabled(), 'should enable after a reason');
    await d.getByRole('button', { name: '儲存調整' }).click();
    const toast = p.locator('[data-toast]', { hasText: '已記錄並通知' }); await toast.waitFor();
    assert(await toast.getByRole('button', { name: '復原' }).count() === 0, 'no 復原 on a credit adjustment');
  });
  await check('availability: toggle a weekday shows a toast with 復原', async () => {
    await go(p, '/teacher/availability');
    await p.getByRole('switch', { name: '星期一' }).click();
    await toastUndo(p).waitFor();
  });
  await check('精彩片段: bad link is caught, ↑↓ reorders, delete removes the row', async () => {
    await go(p, '/teacher/reels');
    await p.locator('.rla-row').first().waitFor();
    assert((await p.locator('.rla-row').count()) === 3, 'demo reels');
    await p.getByRole('link', { name: '新增' }).first().click();
    await p.getByLabel(/Instagram 連結/).fill('https://youtube.com/watch?v=1');
    await p.getByRole('button', { name: '新增', exact: true }).click();
    await p.getByText(/這不是 Instagram Reels 連結/).waitFor();
    await p.getByRole('button', { name: '取消' }).click();
    await p.waitForURL(/\/teacher\/reels$/); await p.getByRole('dialog').waitFor({ state: 'detached' });
    const first = await p.locator('.rla-t').first().textContent();
    await p.locator('.rla-handle').first().focus(); await p.keyboard.press('ArrowDown');
    await p.waitForFunction((t) => document.querySelectorAll('.rla-t')[1]?.textContent === t, first);
    await p.locator('.rla-ib.danger').first().click();
    const toast = p.locator('[data-toast]').filter({ hasText: /已刪除/ });
    await toast.waitFor();
    assert(await toast.getByRole('button', { name: '復原' }).count() === 0, 'no 復原 on a deleted Reel');
    await p.waitForFunction(() => document.querySelectorAll('.rla-row').length === 2);
    assert((await p.locator('.rla-row').count()) === 2, 'row removed');
  });
  await check('teacher pages: axe is clean', async () => {
    for (const path of ['/teacher', '/teacher/calendar', '/teacher/students', '/teacher/requests', '/teacher/requests?tab=reports', '/teacher/payments', '/teacher/consults', '/teacher/availability', '/teacher/reels', '/teacher/more']) {
      await go(p, path); await p.waitForTimeout(500); await axe(p, path);
    }
  });
  await p.context().close();
}

/* ---------- 單堂課 is no longer sold ---------- */
{
  const p = await newPage({ width: 1280, height: 900 });
  await check('single lesson is gone', async () => {
    await login(p, '老師 Iris', '**/teacher');
    await go(p, '/teacher/students/s1/edit');
    const dialog = p.getByRole('dialog', { name: '編輯 王小明' });
    await dialog.getByRole('radio', { name: '一對一' }).waitFor();
    await dialog.getByRole('radio', { name: '團體課' }).waitFor();
    assert(await dialog.getByRole('radio').count() === 2, 'edit sheet must offer only 一對一 and 團體課');
    assert(await dialog.getByRole('checkbox', { name: /已完成諮詢/ }).count() === 0, '已完成諮詢 checkbox must be gone');
    await dialog.getByRole('button', { name: '取消' }).click();
    await switchUser(p, async () => { await p.getByRole('button', { name: '學生 王小明', exact: true }).click(); await p.waitForURL('**/app'); });
    await spaGo(p, '/app/quota');
    await p.getByRole('radio', { name: /^4 堂/ }).waitFor();
    const labels = await p.getByRole('radio').evaluateAll((els) => els.map((e) => e.closest('label')?.querySelector('.grow')?.textContent?.trim()));
    assert(JSON.stringify(labels) === JSON.stringify(['4 堂', '8 堂']), 'quota radios must be exactly 4 堂 and 8 堂, got ' + labels);
    assert((await me(p)).trialAvailable === undefined, 'me must not carry trialAvailable');
  });
  await p.context().close();
}

/* ---------- /__ui gallery: Taman Pagi button family ---------- */
{
  const look = (p, sel) => p.locator(sel).first().evaluate((el) => {
    const c = getComputedStyle(el);
    return [c.backgroundColor, c.borderTopWidth, c.borderTopStyle, c.borderTopColor, c.borderRadius, c.color, c.padding, c.fontSize, c.lineHeight, c.boxShadow, el.getBoundingClientRect().height].join('|');
  });
  await check('ui gallery: buttons', async () => {
    for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
      const p = await newPage(viewport);
      try {
        await go(p, '/__ui');
        await p.locator('[data-gallery=button]').first().waitFor();
        await axe(p, `ui gallery ${viewport.width}`);
        const heights = await p.locator('[data-gallery=button][data-size=md]').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
        assert(heights.length > 0 && heights.every((h) => h >= 44), `${viewport.width}: md buttons must be >= 44px tall, got ${heights}`);
        const primary = '[data-gallery=button][data-variant=primary][data-size=md]:not([disabled])';
        const secondary = '[data-gallery=button][data-variant=secondary][data-size=md]:not([disabled])';
        assert(await p.locator(`[data-ctx=free] ${primary}`).first().evaluate((e) => getComputedStyle(e).backgroundColor) === 'rgb(36, 69, 47)', 'primary background');
        assert(await p.locator('[data-ctx=free] [data-gallery=button][disabled]').first().evaluate((e) => getComputedStyle(e).borderTopStyle) === 'dashed', 'disabled border must be dashed');
        await p.evaluate(() => document.activeElement?.blur());
        await p.keyboard.press('Tab');
        const focus = await p.evaluate(() => { const e = document.activeElement; const c = getComputedStyle(e); return { g: e.hasAttribute('data-gallery'), w: parseFloat(c.outlineWidth), c: c.outlineColor }; });
        assert(focus.g && focus.w >= 2 && focus.c === 'rgb(36, 69, 47)', 'keyboard focus ring: ' + JSON.stringify(focus));
        for (const [name, sel] of [['primary', primary], ['secondary', secondary]]) {
          const free = await look(p, `[data-ctx=free] ${sel}`);
          for (const ctx of ['card', 'sheet']) {
            assert(await look(p, `[data-ctx=${ctx}] ${sel}`) === free, `${viewport.width}: ${name} inside .${ctx} differs from free-standing`);
          }
        }
      } finally { await p.context().close(); }
    }
    const moved = (el) => el.evaluate((e) => { const c = getComputedStyle(e); return { transform: c.transform, scale: c.scale, translate: c.translate, rotate: c.rotate }; });
    const still = (o) => o.transform === 'none' && ['none', '1', '1 1', ''].includes(o.scale) && ['none', '0px', '0px 0px', ''].includes(o.translate) && ['none', '0deg', ''].includes(o.rotate);
    for (const reduce of [true, false]) {
      const ctx = await newCtx({ viewport: { width: 1440, height: 900 }, reducedMotion: reduce ? 'reduce' : 'no-preference' });
      try {
        const p = await ctx.newPage();
        p.setDefaultTimeout(8000);
        await go(p, '/__ui');
        const quick = p.locator('[data-gallery=button][data-variant=quick]').first();
        const arrow = p.locator('[data-gallery=button][data-variant=primary][data-size=md]:not([disabled]) .ic-arrow').first();
        await quick.hover(); await p.waitForTimeout(400);
        const q = await moved(quick);
        await arrow.hover(); await p.waitForTimeout(400);
        const a = await moved(arrow);
        if (reduce) assert(still(q) && still(a), 'reduced motion: quick and .ic-arrow must not move, got ' + JSON.stringify({ q, a }));
        else assert(!still(q) && !still(a), 'normal motion: hover must move quick and .ic-arrow, got ' + JSON.stringify({ q, a }));
      } finally { await ctx.close(); }
    }
  });
}

/* ---------- /__ui gallery: fields, tags, notices ---------- */
await check('ui gallery: fields and tags', async () => {
  const p = await newPage({ width: 1440, height: 900 }, { fonts: true });
  try {
    await go(p, '/__ui');
    await p.locator('[data-gallery=switch]').first().waitFor();
    await p.evaluate(() => document.fonts.ready);
    const h1 = await p.locator('main h1').first().evaluate((e) => getComputedStyle(e).fontFamily);
    assert(h1.startsWith('"Noto Serif TC"'), 'H1 font-family should start with Noto Serif TC, got ' + h1);
    assert(await p.evaluate(() => document.fonts.check('700 32px "Noto Serif TC"')), 'Noto Serif TC 700 did not load');
    await axe(p, 'ui gallery fields');
    const sw = p.locator('[data-gallery=switch]').first();
    assert(await sw.getAttribute('aria-checked') === 'false', 'switch starts off');
    await sw.click();
    assert(await sw.getAttribute('aria-checked') === 'true', 'click should turn the switch on');
    await sw.focus(); await p.keyboard.press('Space');
    assert(await sw.getAttribute('aria-checked') === 'false', 'Space should turn the switch off');
    const input = p.locator('[data-gallery=input-error]');
    assert(await input.getAttribute('aria-invalid') === 'true', 'errored input needs aria-invalid');
    const errId = await p.locator('[data-gallery=field-error] [role=alert]').getAttribute('id');
    assert(errId && (await input.getAttribute('aria-describedby')).split(' ').includes(errId), 'aria-describedby must contain the error id');
    for (const g of ['dot', 'ring', 'diamond', 'cross']) assert(await p.locator(`[data-gallery=tag] [data-glyph=${g}]`).count() > 0, 'missing glyph ' + g);
    assert(await p.locator('[data-gallery=tag] [data-glyph]').count() === 5, 'five tones, five glyph elements');
  } finally { await p.context().close(); }
});

await check('ui gallery: primitives forward className and ref', async () => {
  const p = await newPage({ width: 1440, height: 900 });
  try {
    await go(p, '/__ui');
    const api = p.locator('[data-gallery-api]');
    await api.first().waitFor();
    assert(await api.count() === 5, 'five primitives carry data-gallery-api, got ' + await api.count());
    for (const mt of await api.evaluateAll((els) => els.map((e) => getComputedStyle(e).marginTop))) assert(mt === '28px', 'className mt-7 should give margin-top 28px, got ' + mt);
    await p.waitForFunction(() => document.querySelector('[data-gallery=api-refs]')?.textContent === '5');
    const ok = p.locator('[data-gallery-api][data-tone=success]');
    assert(await ok.getAttribute('role') === 'status', 'success notice needs role=status');
    assert((await ok.textContent()).includes('✓'), 'success notice needs a ✓ glyph');
  } finally { await p.context().close(); }
});

await check('ui gallery: quota states', async () => {
  const p = await newPage({ width: 1440, height: 900 });
  try {
    await go(p, '/__ui');
    await p.locator('[data-gallery=quota]').first().waitFor();
    const looks = {};
    for (const k of ['a', 'x', 'r', 'b', 'f']) {
      looks[k] = await p.locator(`[data-gallery=quota] [data-q=${k}]`).first().evaluate((e) => { const c = getComputedStyle(e); return [c.backgroundColor, c.borderTopWidth, c.borderTopColor].join('|'); });
    }
    assert(new Set(Object.values(looks)).size === 5, 'quota states must look pairwise different, got ' + JSON.stringify(looks));
  } finally { await p.context().close(); }
});

await check('ui gallery: dialog traps focus, Escape closes and returns focus', async () => {
  const p = await newPage({ width: 1440, height: 900 });
  try {
    await go(p, '/__ui');
    const trigger = p.locator('[data-gallery=dialog-trigger]');
    await trigger.waitFor();
    await trigger.click();
    const d = p.getByRole('dialog', { name: '範例對話框' }); await d.waitFor();
    for (let i = 0; i < 6; i++) { await p.keyboard.press('Tab'); assert(await p.evaluate(() => !!document.activeElement.closest('[role=dialog]')), 'focus escaped the dialog'); }
    await p.keyboard.press('Escape');
    await d.waitFor({ state: 'detached' });
    assert(await trigger.evaluate((e) => e === document.activeElement), 'focus should return to the trigger');
  } finally { await p.context().close(); }
});

/* ---------- shell: one nav per width, 320 labels, page head back link, reduced motion ---------- */
await check('shell: one nav per width', async () => {
  for (const [w, h, bottom] of [[390, 844, true], [1440, 900, false]]) {
    const p = await newPage({ width: w, height: h });
    try {
      await login(p, '學生 王小明', '**/app');
      await p.locator('main').first().waitFor();
      const side = p.locator('[data-shell=side]'), bot = p.locator('[data-shell=bottom]');
      assert((await bot.isVisible()) === bottom && (await side.isVisible()) === !bottom, `${w}px: bottom=${await bot.isVisible()} side=${await side.isVisible()}`);
    } finally { await p.context().close(); }
  }
});
await check('shell: 320 labels fit', async () => {
  const p = await newPage({ width: 320, height: 640 });
  try {
    await login(p, '學生 王小明', '**/app');
    await p.locator('[data-shell=bottom]').waitFor();
    // a label is a fit-content flex item, so it can never overflow itself: compare the link (the box that clips) instead
    const bad = await p.evaluate(() => [...document.querySelectorAll('[data-shell=bottom] a')].filter((a) => a.scrollWidth > a.clientWidth).map((a) => a.textContent));
    assert(bad.length === 0, 'labels overflow: ' + bad.join(','));
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'horizontal scroll on /app');
  } finally { await p.context().close(); }
});
await check('shell: page head back link goes to the parent', async () => {
  const p = await newPage({ width: 390, height: 844 });
  try {
    await login(p, '學生 王小明', '**/app');
    await spaGo(p, '/app/quota');
    const back = p.locator('main').getByRole('link', { name: /首頁/ }).first();
    await back.waitFor();
    await back.click();
    await p.waitForURL((u) => new URL(u).pathname === '/app');
  } finally { await p.context().close(); }
});
await check('shell: reduced motion leaves no blur', async () => {
  const ctx = await newCtx({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' });
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  try {
    await login(p, '學生 王小明', '**/app');
    // the blur lives on ::view-transition-*(root), not on <main>: sample the running view-transition animations through the navigation
    await p.evaluate(() => {
      window.__vt = { bad: [] };
      const tick = () => {
        for (const a of document.getAnimations()) {
          const pe = a.effect && a.effect.pseudoElement;
          if (!pe || !pe.startsWith('::view-transition')) continue;
          for (const k of a.effect.getKeyframes()) if ((k.filter && k.filter !== 'none' && !/^blur\(0(px)?\)$/.test(k.filter)) || (k.transform && k.transform !== 'none')) window.__vt.bad.push(`${pe} ${k.filter ?? ''} ${k.transform ?? ''}`);
        }
        requestAnimationFrame(tick);
      };
      tick();
    });
    await p.locator('[data-shell=bottom]').getByRole('link', { name: '行事曆' }).click();
    await p.waitForURL('**/app/calendar');
    await p.waitForTimeout(700);
    const vt = await p.evaluate(() => window.__vt);
    assert(vt.bad.length === 0, 'view-transition animation with a filter/transform under reduced motion: ' + vt.bad.slice(0, 2).join(' | '));
  } finally { await ctx.close(); }
});

await check('⌘K: Escape returns focus to the 快速搜尋 button', async () => {
  const p = await newPage({ width: 1440, height: 900 });
  try {
    await login(p, '學生 王小明', '**/app');
    const btn = p.getByRole('button', { name: /快速搜尋/ });
    await btn.click();
    const d = p.getByRole('dialog', { name: '快速搜尋' }); await d.waitFor();
    await p.keyboard.press('Escape');
    await d.waitFor({ state: 'detached' });
    await p.waitForTimeout(100);
    assert(await btn.evaluate((e) => e === document.activeElement), 'focus should be back on 快速搜尋');
  } finally { await p.context().close(); }
});
await check('button asChild link: hover underline appears; back link lines up with the H1 and is 44px tall', async () => {
  const p = await newPage({ width: 1440, height: 900 });
  try {
    await login(p, '學生 王小明', '**/app');
    await spaGo(p, '/app/quota');
    const back = p.locator('main').getByRole('link', { name: /首頁/ }).first();
    await back.waitFor();
    const before = await back.evaluate((e) => getComputedStyle(e).backgroundSize);
    await back.hover(); await p.waitForTimeout(400);
    const after = await back.evaluate((e) => getComputedStyle(e).backgroundSize);
    assert(before !== after && /^100%/.test(after), `hover underline did not grow: ${before} -> ${after}`);
    const [lb, hb, tb] = await Promise.all([back.boundingBox(), p.locator('main h1').first().boundingBox(), back.locator('span').first().boundingBox()]);
    assert(Math.abs(tb.x - hb.x) <= 1, `back link text starts ${tb.x - hb.x}px away from the H1`);
    assert(lb.height >= 44, `back link hit area is ${lb.height}px tall`);
  } finally { await p.context().close(); }
});
await check('/app/book is a top-level page: no back link', async () => {
  const p = await newPage({ width: 390, height: 844 });
  try {
    await login(p, '學生 王小明', '**/app');
    await spaGo(p, '/app/book');
    await p.locator('main h1').getByText('預約課程').waitFor();
    assert(await p.locator('main').getByRole('link', { name: /首頁/ }).count() === 0, '/app/book still shows ‹ 首頁');
  } finally { await p.context().close(); }
});
await check('sheet: reduced motion leaves no transform on the dialog', async () => {
  const ctx = await newCtx({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' });
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  try {
    await login(p, '學生 王小明', '**/app');
    await p.getByRole('link', { name: /^取消預約：/ }).first().click();
    const d = p.getByRole('dialog'); await d.waitFor(); await p.waitForTimeout(500);
    const t = await d.evaluate((e) => getComputedStyle(e).transform);
    assert(t === 'none' || t === 'matrix(1, 0, 0, 1, 0, 0)', 'dialog still has a transform: ' + t);
  } finally { await ctx.close(); }
});

await check('no uncaught page errors', async () => assert(errors.length === 0, errors.join(' | ')));
await browser.close();
for (const [s, n, m] of results) console.log(`${s === 'PASS' ? '✓' : '✗'} ${n}${m ? `  — ${m}` : ''}`);
const failed = results.filter((r) => r[0] === 'FAIL').length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
