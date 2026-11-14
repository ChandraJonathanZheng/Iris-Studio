# AI Implementation Prompt — Apply “Taman Pagi” Button, Motion & Typography System to IRIS Studio Prototype

> Copy everything from **BEGIN PROMPT** to **END PROMPT** into the coding assistant with access to the real prototype repository. Attach `ButtonAndMotionDesignSystem.md` as the **source of truth**. Do not claim completion without inspecting and verifying the project.

## BEGIN PROMPT

You are a senior front-end engineer, interaction designer, and accessibility-focused UI engineer working on the **IRIS Studio** prototype.

## Objective

**Audit and update the existing prototype** to implement the finalized **Taman Pagi — Button & Motion Design System** in `ButtonAndMotionDesignSystem.md`.

This is a scoped UI + interaction update, **not a full product redesign**. Retain existing page structure, labels, data, routing, business rules, data submission, validation, authorization, and features unless a change is strictly necessary for the requested buttons, palette, typography, or motion behavior.

## Non-negotiable design decisions

### Brand and colors

- Replace previously used Midnight & Stone (`#273447`, `#F7F6F2`, `#E5E9ED`) with:
  - **Forest Green `#24452F`** — primary heading, body text, primary button, dark sections.
  - **Sunlight Gold `#E9B44C`** — accent, highlight, special important CTA, warning/return surface, decorative icons.
  - **Morning Cream `#FBF6EA`** — page background, surfaces, text on forest fill.
- Aim at visual proportion **Cream 60%, Forest 30%, Gold 10%**.
- **Red `#B64E4E` is an approved functional exception**, exclusively for error messages, failure, and destructive action/confirmation.
- Do not introduce further opaque brand colors or greys. Derive subtle backgrounds/borders using alpha or `color-mix` from the approved colors.
- Gold is **not** for normal text on cream. For gold-filled CTAs/warnings use **forest text**.
- The earlier `儲存` prototype had 3 **blue** bouncing dots. **Change their color to Sunlight Gold `#E9B44C` on Forest Green** to honor the newer Taman Pagi rule: exactly 3 core colors plus functional red; preserve the dot animation itself.

### Typography

- Font-family: `'DM Sans', 'Noto Sans TC', sans-serif` (Latin first; Traditional Chinese fallback).
- Import/load fonts reliably. Avoid multiple competing font overrides.
- H1 / H2: weight **900**, line-height **1.3**.
- Subheadings: weight **700**.
- Body: weight **400**, min **16px**, line-height **1.85**.
- Buttons/labels: weight **700**; compact button-specific line-height, not 1.85.
- Count display: big `8` and smaller baseline `堂`.
- Currency: `NTD 6,200`; **never `NT$` or `$`** for the stated interface pattern.
- Friendly corners: default buttons **16px radius**, quick action pills **999px**, icon actions rounded square **12–16px**.

### Button types & confirmed motions

Implement semantic reusable variants and assign every existing button to the correct variant:

| Type | Hover | Pressed |
|---|---|---|
| Primary (`審核收據`, `提交`, `確認`) | **Arrow Glide C:** directional arrow +4px if present | **Micro Press B:** button briefly shrinks/presses (about 0.97×) |
| Secondary (`返回`, `上一步`) | **Soft Fill A** | **Inset Press D** |
| Ghost (`取消`, `重設`) | **Soft Wash A + Underline Reveal B simultaneously** | default subtle press where appropriate (not explicitly custom-selected) |
| Warning (`退回`, `要求補件`) | **Gold Tint A + Return Nudge D** (arrow left 3–4px, only if present) | default gentle press |
| Destructive (`刪除`) | **Icon Nudge D**, about 2px | **Firm Press B** |
| Quick Action (`+ 新增`) | **Pill Expand C** (visual transform, no layout shift) | **Plus Rotate B**, + icon turns 90° |
| Icon Action (edit/settings/more/close) | **Icon Tilt B**, about 8° | **Spring Back B + Compression C:** icon translateY(2px) scale(.85), recover; container fixed |
| Text Link (`查看詳情`) | **Underline Wipe A** | **Arrow Slide B**, +4px if arrow exists |
| Segmented Tabs (`待審核/已確認/需補件`) | subtle feedback | **Stretch Pill C**, 220–280ms active indicator stretches to target then contracts |

Specific semantics:
- `返回` / `取消` are **not destructive**.
- `退回` for correctable submission is **warning/gold**, not red.
- `刪除` / irreversible removal is **destructive/red** with final confirmation dialog.
- `儲存` uses the **custom Save Motion V2** below, instead of generic Primary pressed/hover where effects conflict.
- Badges and status labels must not become fake buttons.

### Special `儲存` motion V2 — must match choreography

Implement with a real async save callback; no fake success.

1. Idle: standard forest primary button labeled `儲存`.
2. Click: button visually shrinks backward (`scale(.92)` for about 120–160ms), label fades out, **outer dimensions remain fixed**.
3. Loading: **3 sequential Sunlight Gold bouncing dots**, stagger 100–120ms, loop 600–700ms until operation succeeds or fails. Prevent double-submit.
4. When actual save succeeds, stop loop gracefully on the final downbeat. Dots fall and fade out one by one, each staggered 60–90ms.
5. Reveal the word **`Saved`** with separate letter animation. Preserve right-to-left reveal of characters in their **correct fixed positions** (D, E, V, A, S) if implementing the original requested choreography; otherwise make the letter order configurable if the existing prototype already uses forward order. End result visually reads `Saved` left-to-right.
6. **Critical V2 change:** when and only when the *entire word* `Saved` is visible, **draw** a checkmark using SVG stroke from **left tip → lower bend → right tip**. Animate `stroke-dashoffset`; do **not** fade in a pre-rendered checkmark. Keep the check location and word layout fixed while the stroke draws; optional minimal pop/settle should not interfere with stroke direction.
7. Hold the final `✓ Saved` state about 1.2–1.8s then return to `儲存` or keep saved according to existing UX.
8. On backend error, **never** show `Saved`: show concise inline `儲存失敗` feedback and allow retry. Restore interactive state reliably even on timeouts/cancellation.
9. Accessibility: `aria-busy`, polite live region for loading/success, keyboard activation, and reduced-motion fallback.

### Main navbar — Elastic Pull + blur/fade page swap

When active navbar item switches from A to B:

- Active capsule around A visually **stretches toward B**, elastically elongates, briefly compresses vertically, then contracts and settles **around B**. It must be visually attached to the old item at the start and fully enclose the new item at the end.
- At the same time, **only the page content region** begins `blur + fade-out` (~200ms); incoming content **fades in and blur→sharp** (~400ms). Keep the navbar itself clear, visible, and tappable.
- Active indicator motion reference **~720ms** total with controlled easing and subtle overshoot. Don't delay route/data state just to complete an animation.
- Manage rapid taps, route changes, browser back/forward, loading, resizing, long menu labels, orientation change, and tab positions: no incorrect active indicator and no content stuck blurred/invisible.
- Main navbar transition is distinct from **Segmented Tabs Stretch Pill**, which is shorter (220–280ms).
- Respect `prefers-reduced-motion: reduce`: no elastic deformation and no spatial blur; show a simple state swap and visible focus/selection.

## Required execution workflow

1. **Inventory BEFORE edits.** Inspect the real codebase and identify all interactive elements: buttons, text links, icon actions, form submit/cancel/back, delete/return, quick-create, tabs, navbar, save. Record each component/file and current class/variant, state, semantic role, and target motion. Pay special attention to `收據審核`, other finance/forms, and all global navigation components. Do not pretend the screenshot inventory is a full code audit.
2. **Map tokens.** Locate old theme variables, hardcoded hex codes, duplicated styles, and conflicting font stacks. Create one central source of truth for palette, type, radius, duration/easing; update component styles without unintended overrides.
3. **Design reusable variants.** Prefer existing component system/patterns if present. Avoid copy/pasting separate animation logic across pages. Add semantic props and suitable icon wrappers so motion targets only the intended icon.
4. **Implement exact chosen motions** as defined above. For each, verify hover/pressed/touch, keyboard focus, disabled/loading, and no layout shift.
5. **Implement Save V2 as a state machine** tied to real save promise or event; ensure safe cancellation/unmount handling and correct error recovery.
6. **Implement navbar motion** synchronized with existing router, not a fake page switch. Use measured item geometry for the elastic pill; support changing layout and browser navigation.
7. **Accessibility + reduced motion.** Ensure keyboard focus-visible (high contrast), minimum usable tap areas, meaningful semantic labels, status feedback not relying on color only, appropriate live announcements, and reduced-motion alternatives.
8. **Validate.** Run existing lint/types/tests/build (as available), inspect desktop/tablet/mobile, test long Traditional Chinese labels, slow/failed requests, repeated taps, focus order and contrast. Fix regressions caused by this task.

## Acceptance criteria

- [ ] Three Taman Pagi colors used as intended, with **red only** as functional destructive/error exception (loading dots must be gold, not blue).
- [ ] No accidental Midnight & Stone hardcoded colors remain in affected UI.
- [ ] Traditional Chinese Noto Sans TC, Latin DM Sans, proper type weights, spacing, and count/currency formats.
- [ ] All 9 chosen button motion systems are mapped and functional on relevant controls.
- [ ] `儲存` success animation draws checkmark **after** fully revealed `Saved` word; left→bend→right; tied to real save response.
- [ ] Main navbar pill truly stretches from A to B while old/new page content blur/fade in overlapping sequence; navigation never becomes stuck.
- [ ] Focus, disabled, loading, errors, confirmation, touch, reduced motion work.
- [ ] No unrelated business workflow, API, routes, data models, permissions, or non-target UI changes.

## Deliverables to provide back

1. **Audit matrix** (`component / location / original style / semantic variant / planned behavior / changed file`).
2. **Change summary** of source files and shared design tokens, with explanations.
3. **Working prototype preview** plus desktop/mobile screenshots or recorded demonstrations of Save V2 and Elastic Pull, if runtime supports it. Otherwise clearly say what could not be visually validated.
4. **Verification results**: build/test output; accessibility and reduced-motion checks; known limitations and items requiring product decisions.
5. **Do not claim deployed or audited** without access to the actual source and verification evidence.

## END PROMPT
