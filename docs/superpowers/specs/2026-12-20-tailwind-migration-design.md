# Tailwind migration + UX fixes: design

**Date:** 2026-12-20 · **Branch:** `feat/tailwind-ui` · **Scope:** `client/`, plus the feature removals in phase R (client + server + tests)

## 1. Intent

The client's styling lives in one 10,514-line `styles.css` (plus `taman-pagi.css` and `pages/Register.css`). It was tuned in layered passes ("later blocks refine earlier ones"), so the same component is redefined many times (`.btn` in 37 rules, `.input` in 43, 57 `!important`). The tokens have drifted from the Taman Pagi design system, and some UX problems have built up along the way.

The user wants three things:

1. Move styling to **Tailwind CSS**, using **shadcn/ui** only where it helps.
2. **Keep the Taman Pagi identity** as it is (colours, typography, the 9 button motions, Save V2, Elastic Pull nav, page blur swap). This is not a visual redesign.
3. **Fix the UX problems** found in the audit (section 6).

The user is explicitly "anti AI-slop": the result must not look like a template or like default shadcn.

## 2. Goals, non-goals, anti-goals

**Goals**
- All client styling written as Tailwind utilities in the JSX, plus a small, deliberate component layer. `styles.css`, `taman-pagi.css` and `Register.css` are deleted at the end.
- Taman Pagi tokens become the Tailwind theme. Off-palette colours become impossible to write (section 5.2).
- Every Tier 1 audit fix (6.2) and every Tier 2 fix the user approves (6.3) is done.
- The app keeps working after every phase, and each phase is one reviewable commit.

**Non-goals**
- New features, backend changes, routing or data-layer changes. The one exception is phase R, which removes features the user already decided to drop.
- Dark mode.
- Changing the Taman Pagi motion choreography. Motions are re-implemented to feel identical.
- Rewriting copy, except the format fixes listed in 6.2.

**Anti-goals** (count as failure even if everything "works")
- Default shadcn look: zinc/slate greys, Inter, `rounded-md` everywhere, `shadow-sm` cards, `ring-offset` focus rings.
- AI-slop tells: gradient blobs, glassmorphism, sparkle/emoji icons, cards with a coloured left border, glow/text-shadow hovers, uniform grids of icon tiles, everything wrapped in a card, blue/purple accents.
- A long-lived dual system. Each phase deletes the legacy CSS its area no longer uses.
- Regressions in accessibility (axe serious/critical > 0), SSR prerender, the single-file proto build, or the Netlify CSP check.

## 3. Constraints

- **Sources of truth, in order:**
  1. The 7 Dec demo (`docs/reference/iris-studio-demo-2026-12-07.html`) decides *which features exist and where*.
  2. `docs/ButtonAndMotionDesignSystem.md` (Taman Pagi) decides *how they look and move*.
  3. `docs/UI-SYNC.md` is superseded.
  Where the demo and Taman Pagi disagree on a visible detail, the demo wins, and the doc is updated to match. Example: the demo uses **`NT$ 6,200`**, so `NT$` stays and the `NTD` rule in Taman Pagi §2 gets corrected.
- **Decisions on record (do not "fix"):**
  - Destructive actions keep the 30 s **Undo** toast; no confirmation dialogs are added.
  - **婉拒 is red/destructive.** The current build shows it as a forest outline, which is a regression from the demo; restore red.
  - LINE login keeps LINE green `#06C755`.
  - **朱紅 seal ink `#B8462B`** is allowed for stamp marks only: the 集滿 seal, the 已約 stamp and the hand-drawn headline underline on the 我的額度 card. It is never used on buttons, body text or errors. It is 4.93:1 on cream (user, 2026-12-20).
  - **Page headings (H1/H2) are serif** across the whole app: Noto Serif TC 700, Latin included. H3 and below stay DM Sans + Noto Sans TC (user, 2026-12-20). This replaces Taman Pagi §2's 900-weight sans headings.
- **Stack:** React 19, Vite 6, TypeScript 5.6, react-router 7, TanStack Query. vaul and cmdk are already used.
- **Builds that must keep working:**
  - `build` (outputs to the .NET `wwwroot`)
  - `build:mock`
  - `build:netlify` (runs `check-csp.mjs`; the CSP allows inline styles, which is fine for Radix)
  - `build:proto` (single-file demo in `docs/demo`, one CSS file, opens from `file://`)
  - SSR prerender of the landing page (`entry-server.tsx` + `scripts/prerender.mjs`)
- **Browser floor:** Tailwind v4 needs Safari 16.4+, Chrome 111+, Firefox 128+. The current CSS already needs `color-mix()` (Safari 16.2+, Firefox 113+), so the floor moves only slightly. Accepted.
- **Language and fonts:** Traditional Chinese UI. DM Sans first, Noto Sans TC second, loaded from Google Fonts in `index.html` (unchanged).
- **e2e:** `e2e/smoke.mjs` (Playwright + axe) uses legacy class selectors (`.lp-bar`, `dialog.rcpt[open]`, `.kpi2 a`, …). Each phase moves the selectors it breaks to role/text locators, or to `data-testid` where no role fits.

## 4. Approaches

| | Approach | Trade-off |
|---|---|---|
| **A** ✅ | **Incremental, per area.** Tailwind v4 runs next to the legacy CSS (legacy in its own cascade layer). Shared primitives come first, then areas migrate one at a time. Each area's UX fixes and the deletion of its legacy CSS land in the same commit. | Two systems coexist during the transition. The app always works, and the user reviews every step, matching how this repo has been built (phased, one commit per feature). |
| B | Big-bang rewrite on one branch; delete `styles.css` at the end. | Cleanest end state, but one giant diff with no review points, and regressions are hard to trace. |
| C | Rewrite `styles.css` with `@apply` behind the existing class names; JSX untouched. | Fastest and safest, but it is only a CSS tidy-up: thousands of semantic class names remain, the real benefit of Tailwind is lost, and Tailwind advises against it. |

**The user picked A.**

## 5. Design

### 5.1 Tooling

- Add `tailwindcss` v4 and `@tailwindcss/vite`.
- Add `class-variance-authority`, `clsx`, `tailwind-merge` (v3, Tailwind v4 aware), `@radix-ui/react-slot`, `@radix-ui/react-dialog`, `@radix-ui/react-popover`, `@radix-ui/react-dropdown-menu`.
- shadcn is used **only** for Dialog, Popover, DropdownMenu, Drawer (wraps vaul) and Command (wraps cmdk). These are copied into the repo and **restyled completely**: no shadcn default class survives review. Button, Card, Tag, Field and the rest are written from the Taman Pagi spec, because shadcn's versions would be fully overwritten anyway.
- New CSS entry: `src/app.css`, which contains `@import "tailwindcss"`, the theme (5.2), base styles, the motion keyframes, and the legacy import (5.3). `main.tsx` imports only `app.css`.
- Restrict Tailwind source scanning to `client/src`. Otherwise it would scan `dist*` and the large demo HTML files.
- `cn()` = `twMerge(clsx(...))`, with tailwind-merge extended for the custom font-size tokens. Without that, `text-h1` and `text-forest` would be merged as conflicting.

### 5.2 Theme: Taman Pagi as Tailwind tokens

**Colours**
- The default palette is switched off (`--color-*: initial`). The only colours that exist:
  - `forest` `#24452F`
  - `gold` `#E9B44C`
  - `cream` `#FBF6EA`
  - `danger` `#B64E4E`
  - `line-green` `#06C755` (LINE button only)
  - `seal` `#B8462B` (stamp marks on the 我的額度 card only; see section 3)
- Derived shades come from opacity modifiers on these colours (`bg-forest/8`, `border-forest/16`, `text-forest/76`; Tailwind v4 compiles these to `color-mix`). They replace today's derived variables: `--muted` = `forest/76`, `--line` = `forest/16`, `--control-border` = `forest/55`, tints = `forest/6–10`, gold soft = `gold/24`, danger soft = `danger/10`.
- Semantic aliases (`muted`, `line`, `control`) can be defined as theme colours where that reads better.
- A stray `#55665a`, `#2F6FE4` or `bg-gray-500` cannot be written any more.

**Type scale**
- About 20 sizes in use today (11–40 px) collapse to these steps:

| Token | Size / line height | Use |
|---|---|---|
| `over` | 12/16 | overline, letter-spaced |
| `caption` | 13/20 | |
| `sm` | 14/22 | |
| `base` | 16 / 1.85 | body |
| `lg` | 18/28 | subheading, 700 |
| `h2` | 24/32, 20/28 under the nav breakpoint | 900 |
| `h1` | 32/40, 28/36 under the nav breakpoint | 900 |
| `count` | | big numbers, tabular |

- The landing hero may keep its own display size (`clamp()`).
- Buttons use line height 1.3, not body 1.85 (Taman Pagi §2).

**Radius**
- About 15 values collapse to five:

| Token | Value | Use |
|---|---|---|
| `inner` | 8 | |
| `card` | 12 | also the tab pill |
| `button` | 16 | also the segmented track |
| `icon` | 14 | |
| `full` | 999 | |

- Keep the `corner-shape: squircle` progressive enhancement.

**Shadows**
- The defaults are switched off. Only `raised`, `soft` and `nav` exist, all tinted forest, at today's values.

**Motion**
- Durations: `button` 160, `tabs` 260, `navbar` 720.
- Easings: `button` `cubic-bezier(.2,0,.2,1)`, `spring` `cubic-bezier(.34,1.56,.64,1)`.
- The keyframes for page swap, Save V2 dots, letters and check draw are `--animate-*` theme entries.
- Reduced-motion behaves exactly as today.

**Breakpoints**
- `nav` = 900 px. This is the sidebar/bottom-nav switch and the existing dominant breakpoint.
- Keep `sm` 420 for the narrow-phone tweaks that exist today.
- Drop the stray 360/520/720/760 breakpoints unless a screen needs one.

**Spacing:** Tailwind's 4 px scale (Taman Pagi's 8 px base fits it).

### 5.3 Coexistence during migration

- Import the legacy files into a cascade layer that sits **below** utilities: `@layer theme, base, legacy, components, utilities`, with `styles.css`, `taman-pagi.css` and `Register.css` imported into `legacy`. Utilities then beat legacy rules without `!important`.
- **Caveat:** inside cascade layers, `!important` precedence is reversed, so legacy `!important` rules still beat utilities. To stay out of their way, new markup **never reuses legacy class names**. The two global `!important` rules we want to keep (the reduced-motion kill switch, disabled-state guarding) move into `base` deliberately.
- **Preflight is on from phase 0.** It sits in `base`, below `legacy`, so it only fills in what legacy CSS never set (list bullets, heading margins, button defaults). Phase 0 hunts those regressions with the visual baseline (5.7) and fixes them in the legacy layer, so the app looks the same before any area is migrated.

### 5.4 Component layer (`src/components/ui/`)

Written once and used everywhere. Variants use `cva`. Names are the builder's choice.

- **Button:** the 9 Taman Pagi roles as variants: primary, secondary, ghost, warn, danger (+ solid), quick, icon, link, plus the segmented-tab item. Sizes are sm/md/lg, with a 44 px minimum touch target. It supports `asChild` (Radix Slot) for router `<Link>`. Each variant carries its exact hover/pressed motion from Taman Pagi §4, using transform and opacity only. The ghost underline and link wipe use `after:` utilities and `bg-size` transitions.
- **SaveButton:** the same state machine as today (`components/motion.tsx`), restyled. Its choreography CSS lives in `app.css` as keyframes.
- **MovingPill:** the JS stays as it is; only its classes change.
- **Field:** label + control + hint + inline error. Also Input, Textarea, native Select, Checkbox, Radio and Switch, styled natively. No Radix for form controls; this keeps them SSR-simple.
- **Others:** Tag (status), Notice, Card, ListRow, PageHead (+ back), Empty, Skeletons, Avatar, DateBox, Quota, Toast.
- **Overlays:**
  - Sheet: vaul via the shadcn Drawer, keeping today's route-sheet behaviour (`RouteSheet`, `useSheetClose`).
  - Dialog: Radix via shadcn. It replaces the 7 hand-rolled `<dialog>`s (`rc-dlg`, `ln-dlg`, `rl-dlg`, `cs-help`, `rcpt`, `rpt`, `fx-stop`) as their areas migrate.
  - DropdownMenu: the bottom-nav 更多 menu and the ⋯ row menus.
  - Command: ⌘K.
- **Formatters:** in `lib/date.ts`, one money formatter (`NT$ 6,200`, already `fmtMoney`) and one set of date formats (6.2). Components never format inline.

### 5.5 Global UX rules (apply in every phase)

1. **Colour:** red only for errors and destructive actions. Gold is fill, stroke or decoration, never text on cream.
2. **One filled primary button per view region.**
3. **No card inside a card.** Inner groups use spacing and dividers, not nested bordered or tinted boxes.
4. **No coloured-left-border cards, no glows, no sparkle icons, no decorative gradients.**
5. **One control per job.** Per Taman Pagi #09 (its own example is 待審核 / 已確認 / 需補件), the **segmented control with the forest pill and Stretch Pill motion** is for 2–3 short options: status filters and section or mode switches. That covers:
   - 付款 收據狀態
   - availability 每週時段 / 特殊日期 / 預約設定
   - 行事曆 月/列表
   - the 預約 mode switch

   **Underline tabs** are only for 收件匣's top level (申請 / 付款 / 諮詢). **Chips** (horizontal scroll with an edge fade on phones) are for filter sets with more than 3 options, or ones that don't fit at 390 px: 申請's sub-filters and 學生's filters. Never stack two controls of the same kind. *(Builder-check clarification; the Taman Pagi doc answered it.)*
6. **Back navigation:** one pattern on every sub-page, `‹ <parent name>` as a text link at the top-left (*builder's call, made here*).
7. **Status:** dot + word, with the dot shape or fill varying by tone, so colour is never the only signal (existing rule, now enforced in `Tag`).
8. **Width on desktop:** a page has one content width. Every block on the page uses it: dashboards up to 960 px, forms and reading up to 720 px. No mix of full-width and narrow blocks on one page. The two homes depend on Tier 2 #5:
   - If #5 is approved, they use up to 1200 px in two columns.
   - If it is declined, they stay one column and every block takes the width of today's cards.
9. **Dashed borders** only for drop zones and the disabled state (Taman Pagi §7). Never two dashed elements stacked. **Exception:** inside the 我的額度 stamp card (6.4), empty slots, the 已約 stamp and the card's divider are dashed, as in the user's design.
10. **Legend chips** must not look tappable.

### 5.6 Out of scope for UX fixes

Anything that adds or removes a feature relative to the 7 Dec demo, unless it is listed in 6.3 and approved by the user.

## 6. Audit

Method: mock server, screens captured at 390×844 (touch) and 1440×900 on 2026-12-20, plus a code scan of the CSS.

Screens seen:
- Landing hero, login
- Student: home, 預約課程, 堂數與付款
- Teacher: home, 行事曆, 學生, student detail, 收件匣 (申請, 付款), 更多

Every other screen gets the same audit at the start of its phase. The rules in 5.5 apply to those screens too.

### 6.1 Code findings

- `styles.css` is layered by overrides: 37 `.btn` rules, 43 `.input` rules, 57 `!important`, 101 media queries, ~20 font sizes, ~15 radii.
- Off-palette colours:
  - `#55665a` grey, used 25×
  - `#fffdf8`, `#EFE6D2`, `#E2D7BD` and other creams
  - teacher timeline `--tl-now #2F6FE4` (blue) and `--tl-next #D9822B` (orange)
  - 查看收據 renders blue (`rgb(47,111,228)`) and glows on hover
- 37 inline `style={{}}` uses in the TSX.

### 6.2 Tier 1: fix without asking

These change only how things look, not which features exist.

**Global**
- Remove all off-palette colours (enforced by 5.2).
- Normalise type and radius to the scales in 5.2.
- **Dates:** one set of formats replaces today's mix ("Sunday, 2026 - 12 - 20", "2026.12.20 (日)", "2026/12/18", "2026-12-19 23:34:19", "12/28 星期一"):
  - In-app date: `12-22(二)`
  - Slot: `12-22(二) 17:00`
  - Full date (headers, records): `2026-12-20(日)`
  - Upload/record stamp: `2026-12-19 23:34`
  - Never seconds, never English weekdays.

**Student**
- 預約課程: the 24-hour cancellation rule is information, not an error. Show it as a neutral notice: no red, no alert icon.
- 預約課程: the 自由預約/固定時間 switch becomes the standard segmented control. Today it is a white raised card, a third segmented style.
- 堂數與付款 and home quota:
  - Attended, booked and free squares must differ by more than shade (glyph or fill pattern).
  - The legend chips stop looking like buttons.
  - Upload: no stacked dashed elements.

**Teacher**
- Home:
  - 今日待辦 loses the tinted container around its four cards (card-in-card), and shows one count per tile instead of a repeated 待處理 pill.
  - The timeline's now/next markers use forest/gold.
  - 查看收據 becomes a forest text link (Taman Pagi #08).
  - The header date is in Chinese format.
- 行事曆:
  - Lesson cards lose the coloured left border.
  - The legend dots differ by shape, not only shade.
- 收件匣:
  - 申請's sub-filters (改時間 / 回報 / 新學生 / 等學生回覆) become chips instead of a second tab bar. At 390 px the current segmented row is cramped. 付款's 待審核 / 已確認 / 需補件 stays segmented (5.5 #5).
  - Slot compare: when the date is unchanged, the time change carries the emphasis. Today the same `12/28` is printed huge twice while the actual change (11:00 → 18:30) is small.
  - 婉拒 is red again.
  - The receipt card loses its nested grey fact boxes.
- Student detail:
  - Only one filled button. 通知學生繳學費 stays primary when it shows; LINE 聯絡 becomes secondary.
  - The 鼓勵 prompt loses the sparkle icon.
- 更多: 登出 is forest, not red. Logging out is not destructive.
- Desktop: one content width per page (5.5 #8). Today on student home the banner and 選單 are 1105 px wide while the cards below are about 720 px.

### 6.3 Tier 2: changes to what is on screen

These differ from the 7 Dec demo. **The user approved all five on 2026-12-20.**

1. **Student home 選單 grid.** On phones, 4 of its 8 tiles (預約課程, 行事曆, 通知, 個人資料) repeat the bottom nav. On desktop, all of them repeat the sidebar. Proposal: keep only the 4 that have no other entry point (改時間, 我的堂數, 上傳收據, 聯絡 Iris).
2. **Student home 預約課程 appears 3×** (tile, quota card button, nav). Proposal: drop the quota card's button on home; the quota page keeps it.
3. **Teacher student detail shows 下一堂 twice** (課程狀態 row and 下一堂 card). Proposal: keep the card, drop the row.
4. **Teacher 行事曆 marks every future open day with a 可預約 dot**, so the dots carry little information. Proposal: show dots only for lessons and pending changes.
5. **Desktop two-column homes (≥1200 px).** Student: 待你處理 + 下一堂 beside the quota. Teacher: 今日待辦 beside 今天的課. This uses space that is empty today.

### 6.4 我的額度 becomes a stamp card (user's design, 2026-12-20)

The user supplied two mockups ("狀態 1：堂數用完" and "狀態 2：還有 3 堂"). The card replaces today's quota squares and legend chips on student home and 堂數與付款. It is built in P3.

**In progress**
- Overline 我的額度, plus the pack size on the right: `8 堂方案 · 第 N 張`, where N = the count of confirmed payments.
- Serif headline `{name}，還有 {credits} 堂課等著你`, with a seal underline under `{credits} 堂課`.
- One line under it: `這張課卡已經蓋了 {used} 個章，再 {credits} 次就集滿了。`
- Stamp grid, five per row:
  - attended = forest ink stamp (slightly rotated, uneven edge, leaf mark) with the date below
  - booked = dashed seal ring with `已約` + date, labelled 已預約
  - free = dashed `line` ring with the slot number, labelled 可預約
- A plain-text legend on one line (not pills): `● 已上課 7  ◌ 已預約 1  ◌ 可預約 2`.
- 下一堂 strip: date, time and lesson type.
- Iris's note: the existing 給學生的鼓勵 text, with Iris's initial and the date of the last lesson.
- Primary `預約下一堂 →`, then `歷程記錄` (link) and `加入以來累積 {attended} 堂` on one baseline.

**Full (credits = 0, nothing booked)**
- Headline `{name}，這張課卡集滿了` with the underline under `集滿了`.
- Line: `{size} 堂課都上完了，謝謝你這一季認真的練習。`
- The grid is all stamped, with a rotated seal stamp `集滿 · {size} / {size}` over it.
- A big serif `{attended}` with `堂課，加入 Iris 以來累積完成`.
- Iris's note.
- `想繼續練習嗎？三步就能續卡`: 1 選方案 · 2 匯款 · 3 上傳證明.
- Primary `購買新方案 →` at full width, then `歷程記錄`.
- No disabled buttons and no zero-value pills.

**Adapted to the real app (calls made here)**
- The copy is about vocal lessons with Iris as the only teacher. The mockups' yoga copy and teacher names are placeholders.
- The grid size follows the current logic (`max(packageSize, attended-in-pack + booked + credits)`): 4 or 8 slots, growing when leftover credits stack on a new pack.
- No expiry line: `lib/legal.ts` says 堂數沒有使用期限.
- No handwriting font, because CJK handwriting faces lack Traditional glyphs. No emoji.
- `THANK YOU` on the seal becomes `謝謝你`.
- `有問題？問問櫃台` becomes `有問題？傳 LINE 給 Iris`, linking to the studio LINE (there is no front desk).

## 7. Phases

One commit per phase (P4 has one per sub-phase) on `feat/tailwind-ui`. Each phase:
1. Audits its screens.
2. Migrates their markup to Tailwind and the component layer.
3. Applies the Tier 1 fixes (plus approved Tier 2 fixes).
4. Switches its dialogs and sheets to the new primitives.
5. Deletes the legacy CSS that only its screens used.
6. Updates the e2e selectors it broke.
7. Stops for the user's review before the next phase starts. Feature-level proposals found in a phase's own audit go to the user then, like Tier 2.

**Shared pieces switch over once, everywhere.** The shell (P2), the shared components (`Tag`, `Quota`, `PageHead`, `DateBox`, `SlotPicker`, `TeacherStatus`) and the date formatters (P1) change on every screen in the phase that introduces them. No duplicate old/new copies are kept. The commit lists the resulting diffs on screens outside the phase.

| Phase | Scope |
|---|---|
| **R Removals** | Features the user decided to drop on 2026-12-11 because the 7 Dec demo lacks them. They are still in the code. Removed before any styling work so none of it is wasted. Details below. |
| **P0 Foundation** | Dependencies, `app.css`, theme, legacy layer, preflight regressions fixed, `cn`, shadcn config, visual-baseline script. No visible change. |
| **P1 Primitives + Auth** | Component layer (5.4) and formatters. Auth migrated: Login, Register (deletes `Register.css`), Forgot, Reset, Pending, AccountLinks. |
| **P2 Shell + overlays** | Sidebar, bottom nav + 更多 menu, ⌘K, Toast, RouteSheet, Dialog primitive, PageHead/back, page blur swap. Shared by both apps, so it goes before them. |
| **P3 Student** | Home, book + confirm, move, cancel, calendar, quota (the 6.4 stamp card), alerts, profile, 固定時間. |
| **P4a Teacher home + 行事曆** | |
| **P4b Students** | List, detail, and its sheets (remind, adjust, edit, payments, book, propose). |
| **P4c 收件匣** | 申請, 付款, 諮詢, and their sheets and dialogs. |
| **P4d Rest of teacher** | 更多, availability, reels, profile, privacy requests, packages. |
| **P5 Public** | Landing, consult, legal. |
| **P6 Cleanup** | Delete `styles.css`, `taman-pagi.css` and the legacy layer. Correct `ButtonAndMotionDesignSystem.md` (NT$, the 朱紅 seal exception in §1, serif H1/H2 in §2, implementation map to the new components) and the README styling notes. Rebuild the proto demo in `docs/demo`. |

### Phase R: removals

**The user chose "remove first" on 2026-12-20.**

Each removal is one commit covering the client, the msw mock handlers, the server endpoint(s) and their tests, and the docs (FEATURES/FLOW/BACKEND) that describe it:

1. **R1 Email verification:** the `/verify-email` route and `VerifyEmail` page, `POST /api/me/email/verification`, `POST /api/auth/verify-email`, and the verification email.
2. **R2 Unsubscribe:** the `/unsubscribe` route and page, `POST /api/unsubscribe`, and the unsubscribe links in email templates.
3. **R3 Notification preferences:** `components/EmailSettings.tsx` (student 個人資料) and `PUT /api/me/notifications`.
4. **R4 Credit-adjustment undo:** the 復原 on the 調整堂數 toast and `POST /api/teacher/credit-adjustments/{id}/undo`.
5. **R5 Reels restore:** the 復原 on the Reel-deleted toast and `POST /api/teacher/reels/{id}/restore`.
6. **R6 單堂課:**
   - New purchases are refused with 409 `已停止提供單堂課。`, and the student UI no longer offers it.
   - The teacher's 已完成諮詢 eligibility toggle goes away.
   - Past 單堂課 payments and lessons still display.
   - The 單堂課 sentence in `lib/legal.ts` is updated to match. This is a legal-text change, so it is called out in the commit for the user's review.

**Notes**
- No database migrations: unused columns stay.
- R4 and R5 override the general "keep the 30 s Undo" rule. The 11 Dec decision is the more specific and the later one.
- `server` tests and `e2e/smoke.mjs` must pass after each commit.

## 8. Verification (every phase)

- `npm run typecheck` and `npm run build:mock` pass. P0 and P6 also run `build:proto` (open from disk) and `build:netlify` (CSP check).
- `e2e/smoke.mjs` passes against the mock build, including axe with 0 serious/critical violations.
- **Visual:**
  - The phase's screens are captured at 390×844 and 1440×900, before and after, and shown to the user with the commit.
  - Screens **not** in the phase are pixel-diffed against the baseline from P0, with the shell masked from P2 on. The only changes allowed are the shared-piece diffs listed in the commit (section 7).
  - The baseline is refreshed after each phase.
- Spot-check reduced motion: button and nav motion off, state still visible.

## 9. Who decided what

**The user decided:**
- Keep Taman Pagi.
- Migrate to Tailwind and fix the UX.
- Approach A.
- All five Tier 2 changes approved.
- Remove the 11 Dec features first (phase R).
- The 我的額度 stamp card design (6.4).
- 朱紅 for stamps only.
- Serif page headings app-wide.
- Subagent-driven execution.

**Calls made in this doc:**
- Tailwind v4.
- shadcn limited to Dialog, Popover, DropdownMenu, Drawer and Command.
- Native form controls.
- Default palette and shadows switched off.
- The type and radius scales (5.2).
- The back-navigation pattern.
- Date formats.
- Content widths.
- Phase order.
- NT$ stays (demo over doc).
- 婉拒 restored to red.

**Left to the builder:**
- Exact class strings and file split.
- shadcn CLI vs hand-copying, and whether to add an `@/` import alias.
- How the visual-baseline and unused-CSS checks are scripted.
- Exact px within the scale steps.
- `data-testid` vs role locators per case.
