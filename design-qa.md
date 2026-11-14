# IRIS Studio login refinement — verification

- Source visual truth: `/mnt/c/Users/gets_/Downloads/User attachment.png` (851 × 1848 pixels).
- Implementation: `client/src/pages/Auth.tsx` (`Login`) and the `.au-login` block in `client/src/styles.css`.
- Intended states: default, teacher selection, password visibility, hover, keyboard focus, disabled/loading, inline validation, API error, LINE error, password-reset success.
- Intended viewports: 320–767px mobile, 768–1023px tablet, 1024px+ desktop; form maximum width 440px.
- Implementation screenshot: not captured.
- CSS viewport / device density normalization: not measured; browser verification was explicitly declined by the user.
- Full-view comparison evidence: unavailable; no rendered comparison performed.
- Focused comparison evidence: unavailable for the same reason.

## Code review

- Original logo asset, `IrisLogo`, `Icon`, auth class conventions, API endpoints, role redirects, return navigation, demo sign-in, registration and password-recovery routes are retained.
- Noto Sans TC is already loaded; login prefers it without adding dependencies.
- Local palette matches the requested warm ivory / deep sage values.
- Fields are 54px high with 14px corners; controls and action links have touch targets of at least 44px. The form is single-column with 20–24px mobile gutters, safe-area insets, and scrollable content for short screens/keyboards.
- Buttons and input states include hover, focus, disabled, loading, and error feedback; reduced-motion preferences are respected.
- Computed text contrast: primary button 5.83:1, secondary text 4.63:1, error text 5.00:1 on their respective backgrounds.
- Botanical decoration reuses only the top/bottom artwork from the supplied reference as non-interactive CSS backgrounds, feathered with masks. It is bundled from `client/src/assets/login-botanical-reference.png` so a missing asset fails the build. The form and logo remain live UI.
- Existing registration changes are preserved. The recovery link now shares the password label row, reducing form height without reducing its 44px touch target. Password errors occupy their own full-width row. Narrow form controls have `min-width: 0` and the password toggle keeps its focus ring inside the control.

## Findings and remaining checks

- Browser-based visual comparison, responsive rendering, interaction checks, mobile keyboard behavior, console inspection and live authentication checks were not run, at the user’s request.
- TypeScript check: passed.
- Full mock build and prerender: passed for the latest refinement (`npm run build:mock`, including TypeScript, client bundle, SSR bundle and prerender).
- Whitespace check (respecting existing CRLF line endings): passed.
- Development server: `/login`, the current login source and the bundled artwork all return HTTP 200 at port 5175. This is an HTTP/source check, not browser verification.
- Comparison history: no visual iterations; no rendered evidence available.

final result: blocked

The blocked status applies to visual QA: the user selected build and code review only. It does not imply a known visual defect.
