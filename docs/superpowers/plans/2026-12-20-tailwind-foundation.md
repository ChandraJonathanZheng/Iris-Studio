# Tailwind foundation, primitives + auth, shell (P0–P2): implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put Tailwind v4 next to the legacy CSS with no visible change, build the Taman Pagi component layer, and migrate Auth and the app shell onto it.

**Architecture:**
- The legacy CSS moves into a cascade layer below Tailwind's utilities. Taman Pagi tokens become the Tailwind theme, and every default palette, shadow, radius and breakpoint is switched off.
- New primitives live in `client/src/components/ui/`, are previewed on a dev-only `/__ui` gallery, and then replace Auth and the shell markup.
- A Playwright screenshot harness guards every step.

**Tech Stack:** Tailwind CSS v4 (`@tailwindcss/vite`), class-variance-authority, clsx, tailwind-merge v3, Radix (slot, dialog, popover, dropdown-menu) via shadcn copies, vaul, cmdk, Vitest (new, unit tests for `lib/`), Playwright + axe (existing), pixelmatch + pngjs (new, visual diff).

**Spec:** `docs/superpowers/specs/2026-12-20-tailwind-migration-design.md` (sections 5, 6.2, 7, 8). Plan 1 (`2026-12-20-r-feature-removals.md`) must be merged first.

## Global Constraints

- **Theme** (`client/src/styles/theme.css`), exact values:
  - **Colours:** `--color-*: initial`, then:
    - `forest #24452F`, `gold #E9B44C`, `cream #FBF6EA`, `danger #B64E4E`, `line-green #06C755`
    - `seal #B8462B`: 朱紅 stamp ink, only for the 我的額度 stamps and underline (P3)
    - derived with `color-mix(in srgb, …)` against cream: `muted` = forest 76%, `line` = forest 16%, `control` = forest 55%, `tint` = forest 8%, `wash` = forest 6%, `gold-soft` = gold 24%, `danger-soft` = danger 10%
    - `paper` = cream 40% + white. The one card surface; it replaces the stray `#fffdf8` (*plan call*).
  - **Text:** `over` 12px/16px tracking .16em, `caption` 13/20, `sm` 14/22, `base` 16/1.85, `lg` 18/28, `h2` 24/32 (20/28 below 900px), `h1` 32/40 (28/36 below 900px), `count` 48/1 (*plan call*). `h1` and `h2` read CSS vars set per breakpoint in `base.css` (`@theme inline`).
  - **Radius:** `--radius-*: initial`, then `inner 8px`, `card 12px`, `icon 14px`, `button 16px`. `rounded-full` stays.
  - **Shadow:** `--shadow-*: initial`, then:
    - `soft` = `0 1px 2px rgb(36 69 47/.05), 0 2px 8px -2px rgb(36 69 47/.06)`
    - `raised` = `0 1px 2px rgb(36 69 47/.04), 0 8px 24px -8px rgb(36 69 47/.08)`
    - `nav` = `0 0 0 1px var(--color-line), 0 10px 30px -12px rgb(36 69 47/.28)`
  - **Breakpoints:** `--breakpoint-*: initial`, then `sm 420px`, `nav 900px`, `wide 1200px`.
  - **Font:** `--font-*: initial`, then:
    - `--font-sans: "DM Sans", "Noto Sans TC", sans-serif`
    - `--font-serif: "Noto Serif TC", serif`, for every H1/H2 app-wide, weight 700 (user decision 2026-12-20). H3 and below stay sans.
  - **Easing:** `--ease-button: cubic-bezier(.2,0,.2,1)`, `--ease-spring: cubic-bezier(.34,1.56,.64,1)`.
- **Durations** are literal utilities: `duration-160` (buttons), `duration-260` (tabs), `720` ms (nav, JS).
- **Motions** follow `docs/ButtonAndMotionDesignSystem.md` §4–§6 exactly (values in Task 5). Only transform, opacity, clip-path, SVG stroke and scoped colours animate. No `transition-all`.
- **Naming:** new markup never uses a class name that exists in `styles.css`, `taman-pagi.css` or `Register.css`.
- **Shared pieces switch once.** Formatters, ui.tsx exports, SaveButton, Toast, Sheet and Shell change for every screen in the task that rebuilds them.
- **Every task ends green:**
  - `npm run typecheck`, `npm run test:unit`, `npm run build:mock`
  - `node e2e/smoke.mjs` against the mock preview
  - `npm run visual:check` (rules per task)
  - Task 2 and Task 10 also run `npm run build:proto` and `npm run build:netlify`.
- **Commits:** one per task (the spec's "one commit per phase" becomes one commit per task, for smaller reviews). Conventional English subject, ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Stops:** after Task 2 (end of P0), Task 8 (end of P1) and Task 10 (end of P2), stop and show the user before/after screenshots.

## Review Focus

1. **Legacy CSS leaking into new markup.** Element selectors and `!important` rules in the legacy layer still win over utilities. Primitives placed inside common legacy containers must render identically. Test in Task 5.
2. **320 px phones and long Chinese labels.** No horizontal scroll on `/login`, `/register` or `/app`, and bottom-nav labels don't wrap. Tests in Task 1 (viewport), Task 8 and Task 10.
3. **Keyboard focus** is visible on every new interactive primitive: a forest outline of at least 2px. Tests in Task 5 and Task 8.
4. **Reduced motion:** no hover or press transform, and no blur left on the page after navigation. Tests in Task 5 and Task 10.
5. **The proto single-file build (`file://`) and the SSR-prerendered landing** both still carry the CSS. Test in Task 2.

---

### Task 1: Visual baseline harness (P0)

**Files:**
- Create `client/e2e/visual.mjs`
- Modify `client/package.json`: devDeps `pixelmatch`, `pngjs`; scripts `"visual:update": "node e2e/visual.mjs --update"`, `"visual:check": "node e2e/visual.mjs"`
- Modify `.gitignore`: add `client/.visual/`

**Interfaces:**
- Produces: `node e2e/visual.mjs [--update] [--mask-shell] [--only <name,…>] [--threshold 0.001]`, run against `BASE` (default `http://localhost:4173`).
  - Baseline goes to `client/.visual/base/<name>@<w>.png`, current shots to `.visual/now/`, diffs to `.visual/diff/`.
  - It prints `name@w  diff%`, one line per shot, and exits 1 if any shot is over the threshold.
  - `--mask-shell` paints over `[data-shell]` elements (plus `.side, .bnav` until Task 10).

- [ ] **Step 1: Write `visual.mjs`.**
  - Context options: `reducedMotion: 'reduce'`. Clock fixed with `context.clock.setFixedTime(new Date('2026-12-20T14:00:00+08:00'))` before any navigation.
  - Before each shot: wait for `document.fonts.ready` and network idle.
  - Full-page screenshots at 390×844 (touch), 1440×900, and 320×640 for `login`, `register` and `student-home` only.
  - Sign in through the login page's demo buttons (`學生 王小明`, `老師 Iris`).
  - Routes:

    ```
    public:  landing /, login /login, register /register, forgot /forgot-password, reset /reset-password?token=x, consult /consult, legal /legal/terms
    student: student-home /app, book /app/book, s-calendar /app/calendar, quota /app/quota, alerts /app/alerts, profile /app/profile
    teacher: t-home /teacher, t-calendar /teacher/calendar, students /teacher/students, student-detail /teacher/students/s3,
             requests /teacher/requests, payments /teacher/payments, consults /teacher/consults, more /teacher/more,
             availability /teacher/availability, reels /teacher/reels, t-profile /teacher/profile, privacy /teacher/privacy-requests
    ```

- [ ] **Step 2: Capture the baseline**

  Run `npm run build:mock && npx vite preview --port 4173 --mode mock` (background), then `npm run visual:update`.

  Expected: 25 routes × 2 viewports + 3 at 320 = 53 PNGs.
- [ ] **Step 3: Prove the harness is deterministic.** Run `npm run visual:check` twice. Expected: every line `0.000%`, exit 0. If not, fix the source of variance (animation, clock, font load) before going on.
- [ ] **Step 4: Commit**: `test: visual baseline harness for the Tailwind migration`

### Task 2: Tailwind v4 next to the legacy CSS, no visible change (P0)

**Files:**
- Modify `client/package.json`: deps `tailwindcss@^4`, `@tailwindcss/vite@^4`, `class-variance-authority`, `clsx`, `tailwind-merge@^3`, `@radix-ui/react-slot`, `@radix-ui/react-dialog`, `@radix-ui/react-popover`, `@radix-ui/react-dropdown-menu`
- Modify `client/vite.config.ts`: add the `tailwindcss()` plugin, and `resolve.alias { '@': '/src' }`
- Modify `client/tsconfig.json`: `"baseUrl": "."`, `"paths": { "@/*": ["src/*"] }`
- Create `client/src/app.css`, `client/src/styles/theme.css`, `client/src/styles/base.css`, `client/src/styles/legacy-fixes.css`
- Modify `client/src/main.tsx`: import only `./app.css`
- Create `client/components.json`: shadcn config with css `src/app.css`, aliases `@/components/ui`, utils `@/lib/cn`

**Interfaces:**
- Produces: every utility from the Global Constraints theme, usable in JSX (e.g. `bg-paper`, `text-h1`, `rounded-button`, `shadow-soft`, `nav:flex`, `max-nav:hidden`).

- [ ] **Step 1: Write `app.css` with this layer order.** The order is not obvious; legacy must sit below utilities:

  ```css
  @layer theme, base, legacy, components, utilities;
  @import "tailwindcss" source(none);
  @import "./styles/theme.css";
  @import "./styles/base.css";
  @import "./styles.css" layer(legacy);
  @import "./taman-pagi.css" layer(legacy);
  @import "./pages/Register.css" layer(legacy);   /* remove the import from Auth.tsx */
  @import "./styles/legacy-fixes.css" layer(legacy);
  @source "./";
  ```

  `base.css` holds (inside `@layer base`): the `body` font and colour, the global `:focus-visible` (3px forest, offset 3px), the h1/h2 size vars per breakpoint, the reduced-motion kill switch copied from `taman-pagi.css`, and the `corner-shape: squircle` support block.
- [ ] **Step 2: Build and compare**

  Run `npm run build:mock`, restart the preview, then `npm run visual:check`.

  Expected: some diffs. These are preflight filling gaps the legacy CSS never set.
- [ ] **Step 3: Fix each diff in `legacy-fixes.css`** (lists, heading margins, button and img defaults, `border-style` resets) until `npm run visual:check` shows every shot ≤ 0.1%. That file is deleted in P6, with a comment saying so.
- [ ] **Step 4: Check the other outputs** (Review Focus 5):
  - `npm run build:proto`, then `grep -c "color-forest" ../docs/demo/assets/iris-studio-demo.css` ≥ 1.
  - `npm run build:netlify` prints `CSP covers every inline script.`
  - `grep -c "找到屬於" dist/index.html` ≥ 1.
- [ ] **Step 5: Run** `node e2e/smoke.mjs`. PASS.
- [ ] **Step 6: Commit**: `build: Tailwind v4 next to the legacy CSS (no visible change)`. Then **stop for the user** (end of P0).

### Task 3: `cn()` and unit tests (P1)

**Files:**
- Create `client/src/lib/cn.ts`, `client/src/lib/cn.test.ts`, `client/vitest.config.ts`
- Modify `client/package.json`: devDep `vitest`; script `"test:unit": "vitest run"`

**Interfaces:**
- Produces: `export function cn(...inputs: ClassValue[]): string`, which is `twMerge(clsx(inputs))`. The merge is extended with `theme: { text: ['over','caption','h1','h2','count'], radius: ['inner','card','icon','button'], shadow: ['soft','raised','nav'], breakpoint: ['sm','nav','wide'] }`.

- [ ] **Step 1: Write the failing tests**:

  ```ts
  expect(cn('text-h1', 'text-forest')).toBe('text-h1 text-forest');
  expect(cn('text-sm', 'text-h1')).toBe('text-h1');
  expect(cn('rounded-card', 'rounded-button')).toBe('rounded-button');
  expect(cn('shadow-soft', 'shadow-raised')).toBe('shadow-raised');
  expect(cn('px-2', false, 'px-4')).toBe('px-4');
  ```

- [ ] **Step 2: Run** `npm run test:unit`. Expected FAIL: module not found.
- [ ] **Step 3: Implement `cn.ts`.** **Step 4:** Run the tests. PASS. **Step 5: Commit**: `feat(ui): cn() aware of the Taman Pagi tokens`

### Task 4: One set of date formats (P1)

**Files:**
- Modify `client/src/lib/date.ts`
- Create `client/src/lib/date.test.ts`
- Change the call sites in:
  - `pages/student.tsx` (fmtDayLine, fmtWeekdayTime, fmtSlotSpaced)
  - `pages/student-fixed.tsx` (fmtSlotSpaced)
  - `components/HomeBlocks.tsx` (fmtStampSec)
  - `pages/teacher-inbox.tsx` (fmtStampMin)
  - the teacher home header in `pages/teacher.tsx` ("Sunday, 2026 - 12 - 20")
  - the payment date in `pages/teacher-students.tsx` ("2026/12/18")
- **Not** `components/RescheduleCard.tsx`: it is reworked in P3.

**Interfaces:**
- Produces:
  - `fmtDate(iso): string` → `12-22(二)` (unchanged)
  - `fmtSlot(iso, time): string` → `12-22(二) 17:00` (unchanged)
  - `fmtFullDate(iso): string` → `2026-12-20(日)` (new)
  - `fmtStamp(isoDateTime): string` → `2026-12-19 23:34` in Asia/Taipei (renamed from `fmtStampMin`)
  - `fmtMoney(n)` → `NT$ 6,200` (unchanged)
  - Deleted: `fmtStampSec`, `fmtDayLine`, `fmtWeekdayTime`, `fmtSlotSpaced`.

- [ ] **Step 1: Write the failing tests**:

  ```ts
  expect(fmtFullDate('2026-12-20')).toBe('2026-12-20(日)');
  expect(fmtStamp('2026-12-19T15:34:19Z')).toBe('2026-12-19 23:34');
  expect(fmtSlot('2026-12-22', '17:00')).toBe('12-22(二) 17:00');
  expect(fmtDate('2026-12-22')).toBe('12-22(二)');
  expect(fmtMoney(6200)).toBe('NT$ 6,200');
  ```

- [ ] **Step 2: Run.** Expected FAIL: `fmtFullDate` and `fmtStamp` are not exported.
- [ ] **Step 3: Implement, delete the four old helpers, and switch every call site.**
  - `fmtWeekdayTime` and `fmtSlotSpaced` become `fmtSlot`.
  - `fmtDayLine` and the inline header and payment dates become `fmtFullDate`.
  - `fmtStampSec` becomes `fmtStamp`.
- [ ] **Step 4: Verify.**
  - `npm run test:unit` PASS.
  - `grep -rnE "toLocaleDateString|weekday: ?'long'|' - '" client/src --include=*.tsx` prints nothing.
  - typecheck and smoke PASS.
  - `npm run visual:check`: diffs only on student-home, t-home, payments, student-detail, book (固定時間) and quota. List them in the commit body.
- [ ] **Step 5: Commit**: `feat: one set of date formats, no seconds, no English weekdays`. Then `npm run visual:update`.

### Task 5: Button family and the `/__ui` gallery (P1)

**Files:**
- Create `client/src/components/ui/button.tsx`, `client/src/components/ui/save-button.tsx`, `client/src/pages/UiGallery.tsx`
- Modify `client/src/components/motion.tsx`: remove SaveButton, keep MovingPill
- Update every SaveButton import
- Modify `client/src/App.tsx`: add `{ path: '/__ui', lazy: … }` only when `import.meta.env.DEV || import.meta.env.MODE === 'mock'`
- Modify `client/src/styles/motion.css`: Save V2 keyframes, created here and imported by `app.css` after `base.css`
- Delete the `.btn.save`, `.sv-*` and `.save-err` rules from `taman-pagi.css`
- Modify `client/e2e/smoke.mjs`

**Interfaces:**
- Produces:
  - `Button` props: `ButtonHTMLAttributes & { variant?: 'primary'|'secondary'|'ghost'|'warn'|'danger'|'dangerSolid'|'quick'|'link'; size?: 'sm'|'md'|'lg'; asChild?: boolean }`, default `primary`/`md`. Also `buttonVariants` (cva).
  - `IconButton` props: `ButtonHTMLAttributes & { label: string; variant?: 'outline'|'flat'|'danger'; asChild?: boolean }`. `label` becomes `aria-label`.
  - `SaveButton` props: the same as today, `{ status: 'idle'|'pending'|'success'|'error'; label?: string } & ButtonHTMLAttributes`.
  - Icons inside buttons are targeted through the existing `ic-<name>` classes that `Icon` already emits.
- Variant motions (Taman Pagi §4; transform only):

| variant | base | hover | press |
|---|---|---|---|
| primary | `bg-forest text-cream`, 1px forest border, shadow `0 1px 2px rgb(36 69 47/.12)` | `.ic-arrow`, `.ic-chev` translate-x 4px | translate-y 1px + scale .97, no shadow |
| secondary | transparent, forest text, 1.5px forest border | `bg-forest/9` | scale .99 + `inset 0 2px 5px rgb(36 69 47/.18)` |
| ghost | transparent, forest text, no border | `bg-forest/6` + 2px underline scales 0→1 from the left over 200ms | scale .98 |
| warn | `bg-gold-soft`, 1.5px gold border, forest text | `bg-gold/42`, `.ic-back` translate-x −4px | scale .98 |
| danger | transparent, danger text, 1.5px danger border | `bg-danger/8`, `.ic-trash`, `.ic-x` translate-x 2px | translate-y 1px + scale .985, 90ms |
| dangerSolid | `bg-danger text-cream` | as danger | as danger |
| quick | `bg-forest text-cream`, `rounded-full` | scale-x 1.04 | `.ic-plus` rotate 90°, 200ms spring |
| link | forest text, no box; 2px underline as a background, size 0→100% over 220ms | wipe | `.ic-arrow`, `.ic-chev` translate-x 4px |
| IconButton | `rounded-icon`, min 44×44; outline = `bg-cream ring-1 ring-line` | svg rotate 8°, 260ms spring; flat adds `bg-forest/7` | svg translate-y 2px + scale .85, 90ms; the container never moves |

- **Shared rules:**
  - `rounded-button` (except quick), `font-bold leading-[1.3]`, `duration-160 ease-button`.
  - Sizes: sm `h-10 px-4 text-sm` (`max-nav:h-11`), md `h-11 px-5 text-base`, lg `h-12 px-6 text-base`.
  - Disabled: `bg-wash text-forest/50 border border-dashed border-forest/35 shadow-none cursor-not-allowed`, no transforms.
  - `motion-reduce:transform-none` everywhere.

- [ ] **Step 1: Write the failing smoke check** `ui gallery: buttons`. On `/__ui` at 390 and 1440:
  - axe has 0 serious/critical violations.
  - Every `[data-gallery=button][data-size=md]` has `getBoundingClientRect().height >= 44`.
  - The primary button's computed `background-color` is `rgb(36, 69, 47)`.
  - The disabled button's `border-top-style` is `dashed`.
  - Pressing Tab onto the first button gives a computed `outline-width` ≥ 2px and `outline-color` `rgb(36, 69, 47)`.
  - With `reducedMotion: 'reduce'`, hovering the quick button leaves its computed `transform` as `none`.
  - **Legacy context:** the gallery renders the same primary and secondary buttons inside `<div class="card">`, `<div class="sheet">` and `<form class="au-form">`. Each has the same computed background, border and height as the free-standing one.
- [ ] **Step 2: Run it.** Expected FAIL: route not found.
- [ ] **Step 3: Implement** `button.tsx`, `save-button.tsx` (same state machine and timings as today: LOOP 650, dots out 350, letters 500, draw 360, hold 1500) and `UiGallery.tsx`, which shows every variant × size, disabled, with and without icons, plus SaveButton driven by buttons that simulate success and error.
- [ ] **Step 4: Run** smoke and visual. PASS. Visual diffs appear only where SaveButton is used; list them.
- [ ] **Step 5: Commit**: `feat(ui): Taman Pagi button family, Save V2 and the /__ui gallery`

### Task 6: Form and display primitives (P1)

**Files:**
- Create `client/src/components/ui/field.tsx`, `tag.tsx`, `notice.tsx`, `card.tsx`, `skeleton.tsx`, `heading.tsx`
- Modify `client/index.html`: add `Noto+Serif+TC:wght@700` to the existing Google Fonts `<link>` (one request; the CSP already allows fonts.googleapis.com and fonts.gstatic.com)
- Modify `client/src/components/ui.tsx`: re-export `Tag`, `Tone`, `Sk`, `PageSkeleton` and `ListSkeleton` from the new files, so call sites don't change
- Modify `UiGallery.tsx` and `smoke.mjs`
- Delete the legacy `.tag`, `.sk`, `.skel` and `.card-sk` rules

**Interfaces:**
- Produces:
  - `Field({ id, label, hint?, error?, required?, children })`: wires `aria-describedby` (hint and error ids) and `aria-invalid` onto its single child control. The error renders as `<p role="alert" class="text-danger text-sm font-bold">✕ {error}</p>`.
  - `Input`, `Textarea`, `Select`: forwardRef native elements. `h-12 rounded-icon bg-paper ring-1 ring-control`, focus `ring-2 ring-forest`, invalid `ring-danger`.
  - `Checkbox`, `Radio`: native inputs with `accent-forest` and a 44px label hit area.
  - `Switch({ checked, onCheckedChange, ...button })`: a `role="switch"` button, `w-11 h-6`, track `bg-control` → `bg-forest`, `bg-cream` thumb.
  - `Tag({ tone: Tone, children })` with `Tone = 'ok'|'accent'|'grey'|'warn'|'bad'`. Glyphs: ok = filled forest ●, accent = gold ● with forest ring, warn = forest ◆, bad = danger ✕, grey = muted ring ○. The pill is `h-7 px-3 rounded-full text-caption font-bold`.
  - `Notice({ tone: 'info'|'warn'|'error', children, action? })`: info has no icon (spec 6.2), and error has `role="alert"`.
  - `Card({ as?, tight?, className, children })` = `rounded-card bg-paper ring-1 ring-line shadow-soft p-5 nav:p-6`; `tight` means `p-0`.
  - `Sk`, `PageSkeleton`, `ListSkeleton`: the same props as today.
  - `H1({ children, className, id })` = `<h1 class="font-serif font-bold text-h1 text-forest">` and `H2(...)` = `<h2 class="font-serif font-bold text-h2 text-forest">`. Every new page and section heading uses these. The explicit `font-serif` utility beats the legacy `h1, h2 { font-family }` element rule.

- [ ] **Step 1: Write the failing smoke check** `ui gallery: fields and tags`:
  - The gallery's `H1` computed `font-family` starts with `"Noto Serif TC"`, and `document.fonts.check('700 32px "Noto Serif TC"')` is true after `document.fonts.ready`.
  - axe is clean.
  - Clicking the Switch flips `aria-checked`, and Space flips it back.
  - The errored `Input` has `aria-invalid="true"`, and its `aria-describedby` contains the error `<p>`'s id.
  - Each Tag tone renders a distinct glyph element (`[data-glyph=dot|ring|diamond|cross]`).
- [ ] **Step 2: Run it.** FAIL. **Step 3: Implement.** **Step 4:** Smoke and visual. Diffs appear only where Tag or skeletons render; list them. **Step 5: Commit**: `feat(ui): field, tag, notice, card and skeleton primitives`

### Task 7: Shared display pieces in `ui.tsx` (P1)

**Files:**
- Modify `client/src/components/ui.tsx`: `DateBox`, `Quota`, `Empty`, `ErrorCard`, `BlurImage`, `Photo` move to Tailwind; same exports and props
- Modify `UiGallery.tsx` and `smoke.mjs`
- Delete the legacy `.dbox`, `.quota`, `.q`, `.photo`, `.blur-img` and `.cap-tag` rules

**Interfaces:**
- Consumes: `Notice`, `Button` (Tasks 5 and 6).
- Produces: `Quota` states that differ by more than shade (spec 6.2):

| state | square |
|---|---|
| attended | filled forest, cream ✓ unless `plain` |
| booked | 2px forest ring, ● unless `plain` |
| free | 1px `line` ring, empty |
| late cancel (`x`) | danger ring + ✕ (always) |
| reported (`r`) | `bg-wash`, no ring |

  `ErrorCard` = `Notice tone="error"` plus `Button variant="secondary" size="sm"` 重試.

- [ ] **Step 1: Write the failing smoke check** `ui gallery: quota states`: render `<Quota attended={1} cancelled={1} reported={1} booked={2} free={3} plain />` and assert that the five state elements (`[data-q=a|x|r|b|f]`) have pairwise different `(background-color, border-width, border-color)` triples.
- [ ] **Step 2: Run it.** FAIL. **Step 3: Implement.** **Step 4:** Smoke and visual; list the diffs (home, quota, calendar, student detail). **Step 5: Commit**: `feat(ui): DateBox, Quota and empty/error states on Tailwind`

### Task 8: Auth on the new primitives (P1)

**Files:**
- Modify `client/src/pages/Auth.tsx`: `AuthCard`, `Login`, `Journey`, `Register`, `PasswordChecklist`, `PasswordBox`, `Pending`, `ForgotPassword`, `ResetPassword`
- Delete `client/src/pages/Register.css` and its `app.css` import
- Delete every `.au-*` and `.auth*` rule from `styles.css`
- Modify `client/e2e/smoke.mjs`

**Interfaces:**
- Consumes: `Button`, `Field`/`Input`/`Checkbox`, `Notice`, `Card`, `H1` (Tasks 5 and 6). Auth titles such as 歡迎回來 become serif `H1`.
- **Keeps:** element ids used by smoke (`#rp1`, `#rp2`, `#rw`, `#cc`, `#pw-rules`), the login botanical artwork (`assets/login-botanical-reference.png`), the LINE button in `bg-line-green`, and all copy.
- **Changes:** `#pw-rules li.ok` becomes `#pw-rules li[data-state=ok]`. The mock-only 示範帳號 box loses its dashed border (spec 5.5 #9) and becomes `bg-wash rounded-card`. The form max-width stays 440px.

- [ ] **Step 1: Update the smoke selectors and add the failing checks.**
  - `auth: no sideways scroll at 320`: on `/login` and `/register` at 320×640, `document.documentElement.scrollWidth <= 320`.
  - `auth: focus ring`: on `/login`, Tab to the 登入 button; computed `outline-width` ≥ 2px.
- [ ] **Step 2: Run smoke.** FAIL on `li[data-state=ok]`.
- [ ] **Step 3: Migrate the markup.** Then `grep -c "\.au-" src/styles.css` prints 0.
- [ ] **Step 4: Verify** smoke, `visual:check --only login,register,forgot,reset` (expected changes), and every other shot ≤ 0.1%. Save before/after PNGs of the five auth screens at 390 and 1440 for the user.
- [ ] **Step 5: Commit**: `feat(auth): login, register and password pages on Tailwind`. Run `npm run visual:update`, then **stop for the user** (end of P1).

### Task 9: Overlays: drawer, dialog, menu, command, toast (P2)

**Files:**
- Create `client/src/components/ui/drawer.tsx`, `dialog.tsx`, `dropdown-menu.tsx`, `command.tsx` (shadcn copies, restyled)
- Modify:
  - `client/src/components/Sheet.tsx`: `RouteSheet` and `useSheetClose` keep their API
  - `client/src/components/CommandMenu.tsx`
  - `client/src/components/Toast.tsx`: same API, plus `data-toast` on the toast element
  - `client/src/components/Shell.tsx`: `StudentMore` on DropdownMenu
  - `client/e2e/smoke.mjs`
- Delete the legacy `.sheet*`, `.sheet-overlay`, `.grab`, `.cmdk*`, `.toast*`, `.bn-more*` and `.bn-pop*` rules

**Interfaces:**
- Produces:
  - `Dialog`, `DialogContent({ title: string; description?: string; size?: 'sm'|'md'|'lg'; children })`, `DialogClose`. Call sites move in their area phases.
  - `DropdownMenu`, `DropdownMenuTrigger`, `DropdownMenuContent`, `DropdownMenuItem`.
  - `CommandDialog`, `CommandInput`, `CommandList`, `CommandEmpty`, `CommandGroup`, `CommandItem`.
  - `Drawer`, `DrawerContent`, `DrawerTitle`.
- **Look:**
  - Overlays are `bg-paper rounded-card shadow-raised`. The overlay backdrop is `bg-forest/30` with no blur.
  - The sheet grabber is `w-10 h-1 rounded-full bg-line`.
  - 更多 menu: the 登出 item is forest (spec 6.2), not red.

- [ ] **Step 1: Update the smoke helpers and add the failing checks.**
  - `toastUndo` becomes `p.locator('[data-toast]').getByRole('button', { name: '復原' })`.
  - `.sheet` becomes `getByRole('dialog')`.
  - New `more menu: Escape closes and returns focus` (student at 390: open 更多, press Escape, the menu is gone, and focus is on the 更多 button).
  - New `⌘K: type 行事曆 + Enter navigates` (teacher at 1440: expect `/teacher/calendar`).
- [ ] **Step 2: Run them.** FAIL: no `[data-toast]`. **Step 3: Implement.** **Step 4:** Smoke PASS; visual diffs appear only for screens with open overlays (none in the baseline). **Step 5: Commit**: `feat(ui): sheet, dialog, menu, ⌘K and toast on Tailwind + Radix`

### Task 10: Shell, page head and page swap (P2)

**Files:**
- Modify:
  - `client/src/components/Shell.tsx`: sidebar, bottom nav and `Frame`, with `data-shell="side"` and `data-shell="bottom"`
  - `client/src/components/motion.tsx`: MovingPill pill classes only
  - `client/src/styles/motion.css`: the view-transition rules and page-swap keyframes, moved from `taman-pagi.css`
- Create `client/src/components/ui/page-head.tsx`
- Modify `client/src/components/ui.tsx`: `PageHead` re-exported from it
- Change the six `PageHead` call sites (each passes its parent: e.g. `back={{ label: '學生', to: '/teacher/students' }}`)
- Delete the legacy `.app`, `.side`, `.bnav`, `.main`, `.logo`, `.kbd-hint` and `.mpill` rules, plus the nav and view-transition blocks in `taman-pagi.css`
- Modify `client/e2e/smoke.mjs` and `client/e2e/visual.mjs` (drop `.side, .bnav` from the mask)

**Interfaces:**
- Produces:
  - `PageHead({ title, over?, under?, back?: { label: string; to: string }, right? })`. The title is rendered with `H1` (serif). `back` renders a `‹ {label}` text link (Button `link` variant) above the title, top-left (spec 5.5 #6).
  - The shell keeps its behaviour: nav items, badges, prefetch on hover/touch, the elastic MovingPill (`bg-gold`), and the ⌘K hint.
- **Layout:**
  - The sidebar shows from `nav:` (900px).
  - The bottom nav shows below it: `shadow-nav bg-cream rounded-card`, padding-bottom `max(12px, env(safe-area-inset-bottom))`.
  - Main content gets `pb-[calc(68px+env(safe-area-inset-bottom)+24px)]` below `nav:`.

- [ ] **Step 1: Update the smoke selectors and add the failing checks.**
  - `.side` becomes `[data-shell=side]`; `.bnav` becomes `[data-shell=bottom]`.
  - `shell: one nav per width`: at 390 the bottom nav is visible and the side nav hidden; at 1440 the reverse.
  - `shell: 320 labels fit`: at 320, each bottom-nav label's `scrollWidth <= clientWidth`, and the page has no sideways scroll on `/app`.
  - `shell: reduced motion leaves no blur`: with `reducedMotion: 'reduce'`, navigate 首頁 → 行事曆; after 500ms, `getComputedStyle(main).filter` is `none`.
- [ ] **Step 2: Run them.** FAIL. **Step 3: Implement.** **Step 4: Verify:**
  - smoke PASS
  - `npm run visual:check --mask-shell`: all non-shell content ≤ 0.1%
  - `build:proto` and `build:netlify` PASS
  - Save before/after shots of student-home and t-home at 390 and 1440 for the user.
- [ ] **Step 5: Commit**: `feat(shell): sidebar, bottom nav, page head and page swap on Tailwind`. Run `npm run visual:update`, then **stop for the user** (end of P2; next is the P3 plan).

---

**Left for the area plans (P3+):** the spec's `ListRow`, `Avatar`, segmented control and chip primitives, and the first Popover use. Each is built with the first area that needs it: student, in P3. Those plans start with the per-phase screen audit (spec 7, step 1).
