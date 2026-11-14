# Taman Pagi — Button & Motion Design System

**Product:** IRIS Studio (website / responsive web app)  
**Status:** Design choices finalized from the button-by-button review; implementation guidance, not evidence of a completed codebase audit.  
**Design direction:** **Hybrid** button system + **Taman Pagi** color and typography.  
**Design character:** tenang namun tegas; terang dan hangat; pemimpin yang bisa diandalkan; jantung komunitas.

> **Supersedes:** The earlier *Midnight & Stone* palette (`#273447`, `#F7F6F2`, `#E5E9ED`) for this project. Preserve the chosen button and navbar motion behaviors; retheme the UI using *Taman Pagi*. Red is the **one functional exception** to the 3-color rule, reserved for errors and truly destructive operations.

## 1. Core color palette

| Token | Name | HEX | Main use |
|---|---|---|---|
| `--color-primary` | Forest Green | `#24452F` | Main text, headings, primary buttons, dark sections, icons |
| `--color-accent` | Sunlight Gold | `#E9B44C` | Emphasis, important highlight/button, active details, decorative elements; green text on gold |
| `--color-base` | Morning Cream | `#FBF6EA` | Main page background, text on forest-green fills, light surfaces |
| `--color-danger` | Functional red **exception** | `#B64E4E` | Form errors, failure, delete and destructive confirmation **only** |

**Visual proportion target:** Cream **60%** · Forest Green **30%** · Sunlight Gold **10%**. Treat this as a visual balance guideline, not a literal pixel quota. The exception red is only shown when semantically needed; never use red decoratively.

### Allowed color combinations

- **Forest Green text on Morning Cream** — headings, labels, body, links, form fields.
- **Morning Cream text on Forest Green** — main button, dark section, footer.
- **Forest Green text on Sunlight Gold** — special CTA, warning-related affordance.
- **Red text on Morning Cream** — error messages and destructive actions; red fill with cream text for final deletion confirmation.
- **Sunlight Gold must not be used as body text on Morning Cream**; contrast is too low. Gold is primarily a fill, stroke, icon, or decoration.
- Hover surfaces, dividers, focus rings and badges use **transparent alpha/color-mix variations of these existing hues**, not additional palette colors. E.g. `color-mix(in srgb, var(--color-primary) 12%, transparent)`.
- A warning/`退回` action uses **gold + forest** rather than the previous theme's amber. Rejection and deletion that are *irreversible* use the functional red exception.

### Contrast checks (calculated against stated HEX values)

| Foreground / Background | Approx. ratio | Guidance |
|---|---:|---|
| Forest `#24452F` / Cream `#FBF6EA` | **9.90:1** | Passes normal text contrast |
| Cream `#FBF6EA` / Forest `#24452F` | **9.90:1** | Passes normal text contrast |
| Forest `#24452F` / Gold `#E9B44C` | **5.64:1** | Passes normal text contrast |
| Gold `#E9B44C` / Cream `#FBF6EA` | **1.75:1** | **Not for normal text** |
| Red `#B64E4E` / Cream `#FBF6EA` | **4.65:1** | Passes normal text contrast (tight margin; retest if changed) |

## 2. Typography

| Role | Font family | Weight | Line height / rule |
|---|---|---:|---|
| H1 / H2 | `DM Sans`, `Noto Sans TC`, sans-serif | **900** | `1.3` |
| Subheading | same stack | **700** | `1.4–1.5` |
| Body | same stack | **400** | **minimum 16px**, `1.85` |
| Button / label | same stack | **700** | `1.2–1.4`, centered, 14–16px depending on context |
| Currency / count | same stack | 700–900 | Tabular numbers; smaller unit label |

**Language:** Traditional Chinese (繁體中文). Latin font **DM Sans first**, Mandarin font **Noto Sans TC second**. Browser font fallback occurs character-by-character. Chinese body text needs looser line spacing than Latin; don't blindly apply body `line-height: 1.85` inside 44px-high buttons.

Use the approved unit pattern: **`8` large + `堂` small baseline unit**. Use **`NTD 6,200`**, not `NT$ 6,200` or `$6,200`.

## 3. Shape, spacing and sizing foundations

- **Hybrid system:** same *semantic role* → consistent shape. Different roles are allowed different shapes.
- **Standard buttons:** 16px corner radius for friendly professional feel.
- **Quick actions / chips:** pill radius `999px`.
- **Icon-only buttons:** rounded square, radius `12–16px`, **44×44px minimum** touch target.
- **Segmented tabs:** 16px outer radius, 12px movable active pill radius.
- **Navigation highlight:** pill / soft rounded capsule, dynamic width based on tab geometry.
- **Height:** desktop 40–44px; touch/mobile 44–48px or larger; do not shrink hit area for minimal visual treatment.
- **Spacing:** 8px base scale; keep all actions legible and avoid simultaneous competing primary CTAs.
- **Global motion baseline:** usually 140–200ms for button feedback; use `cubic-bezier(.2, 0, .2, 1)` for simple transitions. Avoid excessive glow/shadows, page wobble, or animations that alter layout.

## 4. Approved button matrix — all 9 question categories

Decisions below are **user-selected**. Any fallback not explicitly selected is marked as a recommended implementation default.

| # | Component | Example | Base treatment / shape | Hover | Pressed |
|---|---|---|---|---|---|
| **01** | **Primary** | `審核收據`, `提交`, `確認` | Forest filled + Cream text; 16px radius | **C — Arrow Glide:** arrow moves **+4px** horizontally (if arrow exists) | **B — Micro Press:** button scales to ~**0.97**, slight depth/translateY(~1px); then recovers |
| **02** | **Secondary** | `返回`, `上一步`, `取消變更` | Cream/transparent fill, forest outline/text; 16px | **A — Soft Fill:** subtle forest-derived overlay/background tint | **D — Inset Press:** slight inward press, no strong bounce |
| **03** | **Ghost / Tertiary** | `取消`, `重設`, `清除篩選` | Transparent, forest text, no prominent border; 16px hit zone | **A + B together:** Soft Wash background + **Underline Reveal** from left to right | Recommended default: subtle `scale(.98)`; **not separately selected** |
| **04** | **Warning / Return** | `退回`, `要求補件`, `暫停` | Gold-tinted/outlined with **forest text**; 16px | **A + D together:** Gold Tint + leftward **Return Nudge** arrow **3–4px** (only if arrow exists) | Recommended default: small press `scale(.98)`; **not separately selected** |
| **05** | **Destructive** | `刪除`, `永久刪除`, `停用帳號` | Red outline + red label; final confirmation can use red fill + cream label; 16px | **D — Icon Nudge:** trash icon shifts ~**2px** (no icon = no nudge) | **B — Firm Press:** restrained scale/downward pressure; no playful bounce |
| **06** | **Quick Action** | `+ 新增`, `+ 建立課程` | Forest filled + cream text; **pill** | **C — Pill Expand:** optical horizontal expansion (transform, avoid layout shifts) | **B — Plus Rotate:** `+` rotates **90°** and restores on release |
| **07** | **Icon Action** | pencil, settings, more, close | Forest icon on cream / subtle border; rounded **square** | **B — Icon Tilt:** icon rotates ~**8°** | **B+C — Spring Compression:** icon moves down ~**2px**, compresses to ~**0.85×**, then springs back; **container stationary** |
| **08** | **Text Link** | `查看詳情`, `檢視紀錄` | Forest text + optional arrow; no box | **A — Underline Wipe:** underline draws left → right | **B — Arrow Slide:** arrow moves **+4px** then recovers (no arrow = omit) |
| **09** | **Segmented Tabs** | `待審核`, `已確認`, `需補件` | Tinted/outlined segmented track with forest active pill and cream active text | Light focus/hover feedback; recommended default | **C — Stretch Pill** when selection changes: active pill stretches toward target, then contracts around selected tab; target **220–280ms** |

### Mapping / semantic rules

- `返回` = navigation/back, usually **Secondary**; not Warning.
- `取消` = dismiss/cancel, usually **Ghost**; not Red unless it represents a separate irreversible destructive act.
- `退回` = return submitted item for correction: **Warning/Gold**; show reason/confirmation if required by process.
- `刪除` = delete: **Destructive/Red**; final destructive action requires confirmation with clearly stated consequences.
- `儲存` = **Primary styling**, but **special Save Motion V2 overrides generic Primary animation**.
- Status badge `待審核`, `已確認`, etc. is **not a button** unless it is genuinely interactive.
- For text-only button without a directional icon, skip the icon-based animation; do not inject decorative arrows into business UI solely for motion.

## 5. Special custom motion: `儲存` → `Saved` (V2)

**Visual treatment:** Forest Green primary button / Morning Cream text. The loading dots are **Sunlight Gold `#E9B44C` on Forest Green**, preserving their three-dot bouncing motion. The earlier draft used blue dots, but the newer Taman Pagi palette supersedes that color: **red is the only additional functional color** outside the three approved brand colors.

**State machine:** `idle → pressed → loading → completing → success → idle` (or stay in `saved` if the actual screen design requires it). On failure: `loading → error → retry/idle`, **never** show `Saved` on a failed save.

1. **Idle:** `儲存` centered in fixed-width button.
2. **Pressed (~120–160ms):** button shrinks backward, e.g. `scale(.92)` and slight depth, while `儲存` label fades out; outer layout stays fixed.
3. **Loading:** three small Sunlight Gold dots (~6–8px diameter) bounce **in sequence** from left to right, ~600–700ms per loop. Keep looping until the **real async save resolves**; don't fabricate completion.
4. **Loading → success:** let dots descend on the last bounce; dots fade away **one by one**, ~60–90ms apart, total ~180–240ms.
5. **Word reveal:** the final word must read **`Saved`**. The user's originally described *reverse spatial reveal* is **D → E → V → A → S** (characters fill their correct positions from rightmost to leftmost); preserve this when implementing the custom original choreography. If the existing approved V2 demo uses forward order, keep the installed order configurable and preserve the key V2 requirement below.
6. **Check stroke V2 — critical:** **ONLY AFTER the entire word `Saved` is visible**, draw the checkmark stroke in one continuous direction: **left endpoint → bottom bend → right endpoint**, as if hand-drawn. Do not simply fade in a static icon. Reserve checkmark space in layout before drawing and use an SVG path with `stroke-dasharray` / `stroke-dashoffset`.
7. **Success hold:** show `✓ Saved` about **1.2–1.8s**, then reset to `儲存` if another save is permitted (or remain saved if page requires a persistent state).

**Engineering:** disable concurrent submits; keep width/height stable; do not falsely mark success before the API returns; expose `aria-busy`, accessible live status (e.g. `儲存中…`, `已儲存`), keyboard support and reduced-motion alternate. The loading dots now use **Sunlight Gold** so that the revised global color policy remains exactly three brand colors plus red for functional errors/deletion.

## 6. Main navigation: Elastic Pull + synchronized page transition

**Applies to:** main navigation (not segmented tabs).

**Desired visual:** when moving from menu A to menu B, the rounded active capsule around A stretches **toward B** like elastic, subtly expands/contracts, then reforms to **enclose menu B**. In parallel, page A content **blurs + fades out** and page B **fades in + resolves from blur to sharp**.

### Choreography (reference timeline)

| Relative moment | Active pill | Page content |
|---|---|---|
| 0–200ms | begins stretching toward target; anchors visually from A | previous page blur/fade-out |
| ~150–480ms | leading edge reaches B; pill briefly elongates / squashes vertically | new view loads / begins fade-in |
| ~480–720ms | trailing edge catches up; slight overshoot and soft settle around B | new page opacity → 1 and blur → 0 |

**Reference durations:** active indicator ~**720ms**; old content out ~**200ms**; new content in ~**400ms**, overlapping indicator travel. Exact timing is a refinement target, not a requirement to delay routing or data rendering. Respect navigation direction (left/right), container resizing and responsive navigation orientation. Clicking quickly between multiple tabs must not strand the highlight, leave blurred content, or cause a stale page to win.

**Accessibility:** animate only the content region, not the entire browser viewport (keep navigation visible and usable); show active tab via semantics (`aria-current` or appropriate selection pattern), keyboard focus, and a reduced-motion variant with near-instant opacity switch and no stretch/blur. Loading or errors must never leave page inaccessible.

## 7. Global state and accessibility specification

| State | Requirement |
|---|---|
| Default | Clear label, consistent shape/height for its type; icon optional |
| Hover | Only the selected semantic hover motion; treat hover as enhancement, not required for touch |
| Pressed | Selected press motion; immediate visual feedback, no double activation |
| Keyboard focus | Visible **2–3px Forest Green focus ring** with cream separation/offset; never remove focus indicator |
| Disabled | `disabled` semantics, no pointer action or animation; distinguish disabled without relying on hue alone |
| Loading | Keep width stable, show progress, suppress repeated submit while in flight |
| Success | Display success only after a confirmed action; special `儲存` uses V2 |
| Error | Scoped Red `#B64E4E`, adjacent inline error message and an accessible error announcement; not just toast or color |
| Destructive | Confirmation dialog, focus management, Escape/cancel support; red only for destructive semantics |
| Reduced motion | Respect `@media (prefers-reduced-motion: reduce)`; remove nonessential stretch, transform, bounce, blur; keep feedback legible |

- Standard small text contrast target **≥4.5:1**; large text and essential non-text UI indicators should be evaluated against relevant contrast criteria. Test translucent derived colors in actual contexts.
- Avoid `transition: all`; animate `transform`, `opacity`, SVG stroke, and carefully scoped color/background changes.
- Don't animate element width or force document reflows for pill expansion; use transforms/overlay where possible.
- Do not use continuous idle motion. Stop motion when operation completes. Deactivate motion for disabled/hidden elements.
- Preserve logical button order and focus when dialogs close, route changes, or loading transitions.

## 8. Reference CSS tokens (starter, not a complete component implementation)

```css
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;700;900&family=Noto+Sans+TC:wght@400;700;900&display=swap');

:root {
  --color-primary: #24452F;
  --color-accent: #E9B44C;
  --color-base: #FBF6EA;
  --color-danger: #B64E4E; /* functional exception only */
  --font-ui: 'DM Sans', 'Noto Sans TC', sans-serif;
  --radius-button: 16px;
  --radius-pill: 999px;
  --radius-icon: 12px;
  --duration-quick: 140ms;
  --duration-button: 160ms;
  --duration-tabs: 260ms;
  --duration-navbar: 720ms;
  --ease-button: cubic-bezier(.2, 0, .2, 1);
  --surface-soft: color-mix(in srgb, var(--color-primary) 8%, var(--color-base));
  --border-subtle: color-mix(in srgb, var(--color-primary) 20%, var(--color-base));
  --warning-soft: color-mix(in srgb, var(--color-accent) 25%, var(--color-base));
  --error-soft: color-mix(in srgb, var(--color-danger) 10%, var(--color-base));
}

body {
  background: var(--color-base);
  color: var(--color-primary);
  font-family: var(--font-ui);
  font-size: 16px;
  line-height: 1.85;
}
h1, h2 { font-family: var(--font-ui); font-weight: 900; line-height: 1.3; }
h3, h4 { font-weight: 700; line-height: 1.45; }
button { font: 700 15px/1.3 var(--font-ui); }
button:focus-visible, a:focus-visible {
  outline: 3px solid var(--color-primary);
  outline-offset: 3px;
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
```

## 9. Do / Don't and acceptance checklist

**Do:** use Taman Pagi colors across app; apply the 9 motion decisions by semantic component; keep visual hierarchy obvious; make mobile tap targets comfortable; respect async completion and accessible state semantics.

**Don't:** mix back old Midnight & Stone tones; introduce new branded colors for ordinary statuses; use gold text on cream; make all buttons identical; apply warning gold to irreversible deletion; overanimate forms; change business logic for the sake of an animation.

### UI QA checklist

- [ ] Every existing action mapped to correct button semantic type; ambiguous actions documented.
- [ ] All three core colors and red exception applied correctly, with no unexpected old-theme values.
- [ ] Font Latin DM Sans, Traditional Chinese Noto Sans TC; typography weights and spacing checked.
- [ ] All nine selected motion patterns work on desktop; press/tap feedback works on mobile.
- [ ] Save V2: async loading, dots one-by-one exit, `Saved` fully visible **before** check path draws left→bend→right.
- [ ] Navbar Elastic Pull and page blur/fade stay synchronized, including rapid taps and back navigation.
- [ ] Pending/approved/error badges are clearly legible and not misleadingly clickable.
- [ ] Form errors, delete confirmation, loading/disabled, focus-visible, keyboard, and reduced motion verified.
- [ ] Visual regression checks on desktop, tablet, and mobile.

---

**Scope note:** This document formalizes choices from the design discussion. It does **not** claim every actual button in the IRIS Studio source repository has been inspected. The implementation prompt directs an AI developer to perform that inventory before changing code.
