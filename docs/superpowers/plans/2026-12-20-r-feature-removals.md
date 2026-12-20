# Phase R: feature removals. Implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove the six features the user decided to drop on 2026-12-11 (because the 7 Dec demo lacks them) from the client, the msw mock, the server, the tests and the docs.

**Architecture:** One task = one feature = one commit. Each task deletes UI, mock handlers, endpoints and DTO fields together, so every commit builds and passes all tests. No database migrations: columns that become unused stay.

**Tech Stack:** React 19 + TanStack Query (client/src), msw mock (client/src/mocks), ASP.NET Core minimal APIs + EF Core (server/IrisStudio.Api), xUnit integration tests against local SQL Server `.\MSSQLDEV2022` (server/IrisStudio.Api.Tests), Playwright smoke (client/e2e/smoke.mjs).

**Spec:** `docs/superpowers/specs/2026-12-20-tailwind-migration-design.md`, section "Phase R: removals".

## Global Constraints

- No EF migrations. These columns stay in the database: `EmailVerified`, `EmailUpdates`, `EmailReminders`, `ConsultationCompleted`, `IsTrial`, `DeletedAtUtc`.
- Single-lesson refusal is exactly HTTP **409**, code **`trial_removed`**, message **`已停止提供單堂課。`** (as in the 7 Dec demo).
- Past 單堂課 payments and lessons keep displaying as `單堂課`.
- R4 and R5 override the general "keep the 30 s Undo" rule. Every other 復原 stays.
- **Commits:** one per task on `feat/tailwind-ui`. Conventional English subject. End with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Every task ends green:**
  - `dotnet test server/IrisStudio.slnx`
  - `npm run typecheck` and `npm run build:mock` (in `client/`)
  - `node e2e/smoke.mjs` against `npx vite preview --port 4173 --mode mock` of the mock build
- Docs that describe a removed feature are updated in the same commit: `docs/FEATURES.md`, `docs/FLOW.md`, `docs/BACKEND.md`, `README.md`.

## Review Focus

1. **Old email links opened after removal.** `/verify-email?token=…` and `/unsubscribe?t=…` must fall through to the SPA's `*` route and render the landing page, not crash or show a blank page. A mail client POSTing to `/api/public/unsubscribe` must get 404, not 500. Tests go in Task 1 and Task 2.
2. **Users who had switched an email group off.** After R3, update and reminder emails reach them again; the stored column is ignored. Test goes in Task 3.
3. **A stale cached client still offers 單堂課.** Posting `packageSize=1`:
   - with no trial package in config, gets 400 `請選擇方案。`
   - if config still lists a trial package, gets 409 `trial_removed`

   Tests go in Task 6.
4. **Students whose `ClassType` is still `Trial`** (every sign-up before R6). The teacher can set them to 一對一/團體課, and their past lessons still read 單堂課. Test goes in Task 6.
5. **Email change after R1.** It still saves, and no verification email is queued. Test goes in Task 1.

---

### Task 1: R1, remove email verification

**Files:**
- Client:
  - Modify `client/src/App.tsx` (drop the `/verify-email` route)
  - Modify `client/src/pages/AccountLinks.tsx` (delete `VerifyEmail`; `Unsubscribe` stays until Task 2)
  - Modify `client/src/components/EmailSettings.tsx` (drop the verified line and the 重新寄送 button; the component itself goes in Task 3)
  - Modify `client/src/pages/teacher.tsx:544` (drop the `tp-badge` 已驗證/待驗證 line)
  - Modify `client/src/lib/queries.ts` (delete `useResendVerification`)
  - Modify `client/src/lib/types.ts` (drop `emailVerified` from `Me` and the teacher profile type)
  - Modify `client/src/mocks/handlers.ts` and `client/src/mocks/db.ts` (the verify endpoints and `emailVerified`)
- Server:
  - Modify `Endpoints/PublicAuthEndpoints.cs` (delete `POST /api/me/email/verification`, `POST /api/auth/verify-email`, and the `SendVerificationAsync` call at registration, ~line 214)
  - Modify `Endpoints/StudentEndpoints.cs:172` and `Endpoints/TeacherProfileEndpoints.cs:92` (an email change no longer resets `EmailVerified` or sends a link)
  - Modify `Services/EmailDelivery.cs` (delete `AccountTokens.SendVerificationAsync`)
  - Modify `Services/EmailTemplates.cs` (delete the `verify-email` template)
  - Modify `Contracts/Dtos.cs` (drop `EmailVerified` from `MeDto` and `TeacherProfileDto`)
- Tests:
  - Modify `server/IrisStudio.Api.Tests/EmailFlowTests.cs`
  - Modify `server/IrisStudio.Api.Tests/EmailTemplateTests.cs`
  - Modify `client/e2e/smoke.mjs`

**Interfaces:**
- Produces: `MeDto` and `TeacherProfileDto` without `EmailVerified`. `AuthTokenPurpose.VerifyEmail` stays in the enum (old rows), unused. `AccountTokens` keeps only its password-reset members.

- [ ] **Step 1: Write the failing tests**
  - In `EmailFlowTests`, rename `Registration_emails_the_student_and_iris_and_the_verification_link_works_once` to `Registration_emails_the_student_and_iris_and_no_verification_email`:
    - Assert the queued templates are the existing student welcome and Iris notification.
    - Assert `Assert.DoesNotContain(sent, m => m.Template == "verify-email")`.
  - Add `Changing_email_saves_and_queues_no_verification`: a student `PUT /api/student/profile` with a new email returns 200 and queues no `verify-email` row.
  - Add `Verification_endpoints_are_gone`:
    - `POST /api/auth/verify-email` returns 404.
    - `POST /api/me/email/verification` (signed in) returns 404.
  - In `EmailTemplateTests.Only_verify_and_reset_are_sensitive_and_marketing_is_separate`: the sensitive set becomes `["password-reset"]`.
- [ ] **Step 2: Run them and see them fail**

  Run `dotnet test server/IrisStudio.slnx --filter "FullyQualifiedName~EmailFlowTests|FullyQualifiedName~EmailTemplateTests"`.

  Expected: the three new or renamed tests FAIL (a verify-email email is queued; the endpoints answer 400 or 409, not 404).
- [ ] **Step 3: Remove the server pieces** listed under Files. `MeDto` loses its `bool EmailVerified` positional parameter, so update the `new MeDto(...)` call in `/me`. `TeacherProfileEndpoints.Dto` drops `u.EmailVerified`.
- [ ] **Step 4: Run all server tests**

  Run `dotnet test server/IrisStudio.slnx`.

  Expected: PASS.
- [ ] **Step 5: Remove the client pieces** listed under Files.
- [ ] **Step 6: Add the e2e check.** In `smoke.mjs`, add `check('old verify link falls back to the landing page', …)`: `goto(BASE + '/verify-email?token=x')`, then assert the `.lp-bar` link `登入` is visible.
- [ ] **Step 7: Verify the client**

  Run `npm run typecheck && npm run build:mock` in `client/`, then `node e2e/smoke.mjs` against the preview.

  Expected: all PASS, and `grep -rn "verify-email\|emailVerified\|useResendVerification" client/src` prints nothing.
- [ ] **Step 8: Update the docs**: FEATURES, FLOW and BACKEND entries for email verification.
- [ ] **Step 9: Commit**: `git commit -m "feat: drop email verification (not in the 7 Dec demo)"`

### Task 2: R2, remove unsubscribe and the unsent marketing email

`studio-news` is the only marketing template, and no production code sends it. Without the unsubscribe link it must not exist either, so no marketing email can ever go out without an opt-out. Marketing consent records and 同意設定 stay.

**Files:**
- Client:
  - Modify `client/src/App.tsx` (drop `/unsubscribe`)
  - Delete `client/src/pages/AccountLinks.tsx` (empty after this)
  - Modify `client/src/mocks/handlers.ts` (drop `/api/public/unsubscribe`)
- Server:
  - Modify `Endpoints/PublicAuthEndpoints.cs` (delete `pub.MapPost("/unsubscribe", …)`)
  - Modify `Services/EmailDelivery.cs` (delete the `UnsubscribeLinks` class, its constructor parameter, and the `List-Unsubscribe` / `List-Unsubscribe-Post` headers)
  - Modify `Program.cs:57` (drop the `UnsubscribeLinks` registration)
  - Modify `Services/EmailTemplates.cs` (delete `studio-news` and the renderer's unsubscribe-footer branch; `EmailCategory.Marketing` may stay unused)
  - Drop the `links` rate-limit policy only if nothing else uses it (grep `"links"`)
- Tests:
  - `EmailFlowTests.cs`: delete `Marketing_needs_consent_carries_one_click_unsubscribe_and_the_link_withdraws_consent`
  - `EmailTemplateTests.cs`: rewrite `Only_marketing_email_carries_an_unsubscribe_link_and_transactional_email_says_why_it_was_sent` as `No_template_is_marketing_and_transactional_email_says_why_it_was_sent`; update the line 89 assertion
  - `NotificationTests.cs` and `SmtpEmailTests.cs`: wherever headers are asserted

**Interfaces:**
- Produces: `EmailRenderer.Render(template, data)` with no unsubscribe-page argument. Update its callers and tests.

- [ ] **Step 1: Write the failing tests**
  - `Unsubscribe_endpoint_is_gone`: anonymous `POST /api/public/unsubscribe?t=abc` returns 404.
  - `No_template_is_marketing_and_transactional_email_says_why_it_was_sent`: `Assert.Empty(EmailTemplates.All.Where(t => t.Category == EmailCategory.Marketing))`, and every template's rendered text still contains its "why you got this" line (the existing assertion).
- [ ] **Step 2: Run them and see them fail**

  Run `dotnet test server/IrisStudio.slnx --filter "FullyQualifiedName~EmailTemplateTests|FullyQualifiedName~BackendTests"`.

  Expected: FAIL. The endpoint answers 400 `invalid_link`, and `studio-news` is still marketing.
- [ ] **Step 3: Remove the server pieces**, then run `dotnet test server/IrisStudio.slnx`. Expected: PASS.
- [ ] **Step 4: Remove the client pieces.** Add a smoke check: `/unsubscribe?t=x` renders the landing page.
- [ ] **Step 5: Verify**: typecheck, build:mock, smoke. All PASS. `grep -rni "unsubscribe" client/src server/IrisStudio.Api --include=*.ts* --include=*.cs` prints nothing outside `Migrations/`.
- [ ] **Step 6: Update the docs**: mentions of unsubscribe and the marketing email in FEATURES, FLOW, BACKEND and LEGAL.md.
- [ ] **Step 7: Commit**: `feat: drop unsubscribe and the unsent studio-news marketing email`

### Task 3: R3, remove email notification preferences

**Files:**
- Client:
  - Delete `client/src/components/EmailSettings.tsx`
  - Modify `client/src/pages/student.tsx` (Profile: drop `import { EmailSettings }` and `<EmailSettings />` ~line 958)
  - Modify `client/src/lib/queries.ts` (delete `useSaveNotificationPrefs`)
  - Modify `client/src/lib/types.ts` (delete `NotificationPrefs`; drop `emailUpdates` and `emailReminders` from `Me`)
  - Modify `client/src/mocks/handlers.ts` (drop `PUT /api/me/notifications` and those fields)
- Server:
  - `Endpoints/PublicAuthEndpoints.cs`: delete `PUT /api/me/notifications`
  - `Contracts/Dtos.cs`: delete `NotificationPrefsDto`; drop `EmailUpdates` and `EmailReminders` from `MeDto`
  - `Services/EmailDelivery.cs` `SkipReasonAsync`: delete the two `"preference"` lines
  - `Services/EmailTemplates.cs`: delete the `EmailPreference` enum and every `Preference:` argument
- Tests: `EmailFlowTests.cs` (replace `Preferences_turn_off_optional_emails_but_never_payment_confirmations`)

- [ ] **Step 1: Write the failing tests**
  - `Optional_emails_ignore_the_old_preference_columns`:
    - Set a student's `EmailUpdates = false` and `EmailReminders = false` via `app.Db`.
    - Trigger a booking confirmation and a 24 h reminder.
    - Assert both email rows end `Sent`, not `Skipped` with outcome `preference`.
  - `Notification_preferences_endpoint_is_gone`: `PUT /api/me/notifications` returns 404.
- [ ] **Step 2: Run them and see them fail.** Expected: outcome `preference`, and 200 from the endpoint.
- [ ] **Step 3: Remove the server pieces**, then run `dotnet test server/IrisStudio.slnx`. Expected: PASS.
- [ ] **Step 4: Remove the client pieces.** The student 個人資料 page loses its Email 通知 card. Nothing replaces it.
- [ ] **Step 5: Verify**: typecheck, build:mock, smoke. All PASS. `grep -rn "EmailSettings\|NotificationPrefs\|emailUpdates\|emailReminders" client/src` prints nothing.
- [ ] **Step 6: Update the docs**, then **Step 7: Commit**: `feat: drop email notification preferences`

### Task 4: R4, remove undo on credit adjustments

**Files:**
- Client:
  - Modify `client/src/pages/teacher-students.tsx` (~line 451, `AdjustCreditsSheet.save`): the toast keeps its text `` `${name} ${delta > 0 ? '+' : '−'}${Math.abs(delta)} 堂（已記錄並通知）` `` with no `undo`
  - Modify `client/src/lib/queries.ts` (`useAdjustCredits`): no `undo`; response type `{ credits: number }`
  - Modify `client/src/mocks/handlers.ts` (drop the undo route; the POST answers `{ credits }`)
- Server:
  - Modify `Endpoints/TeacherEndpoints.cs:126` (delete `POST /api/teacher/credit-adjustments/{id}/undo`)
  - Modify `Services/BookingService.cs` (delete the adjustment-undo method)
  - Modify the credits POST (`/api/teacher/students/{id}/credits`) to answer `{ credits }`
- Tests: `BackendTests.cs:225` (`Credit_adjustment_requires_reason_and_undo_uses_audit_record_once`)

**Interfaces:**
- Produces: `useAdjustCredits(studentId)` returns the plain TanStack mutation, with `mutateAsync({ delta, reason }) → Promise<{ credits: number }>`.

- [ ] **Step 1: Rewrite the test** as `Credit_adjustment_requires_reason_and_is_audited`:
  - Keep the reason-required and audit-row assertions.
  - Replace the undo half with: `POST /api/teacher/credit-adjustments/{id}/undo` returns 404, and the credits value is unchanged.
- [ ] **Step 2: Run it and see it fail** (the undo answers 204).
- [ ] **Step 3: Remove the server pieces.** `dotnet test server/IrisStudio.slnx` PASS.
- [ ] **Step 4: Remove the client pieces.** Verify: typecheck, build:mock, smoke PASS.
- [ ] **Step 5: Commit**: `feat: credit adjustments no longer offer 復原`

### Task 5: R5, remove Reels restore

Delete stays a soft delete on the server (no migration); only the way back is removed.

**Files:**
- Client:
  - Modify `client/src/pages/teacher-reels.tsx:117-125` (`onDelete`): toast `` `已刪除 ${label(r)}` `` with no `undo`
  - Modify `client/src/lib/queries.ts` (`useDeleteReel` returns `{ remove }` only)
  - Modify `client/src/mocks/handlers.ts`
- Server: Modify `Endpoints/ReelEndpoints.cs:155` (delete `POST /api/teacher/reels/{id}/restore`)
- Tests:
  - `ReelTests.cs:80`
  - `client/e2e/smoke.mjs:311` (`精彩片段: … delete offers 復原`)

- [ ] **Step 1: Rewrite the test** as `Delete_is_soft_and_hides_it_from_admin_and_public_lists`:
  - Keep the double-delete and `DeletedAtUtc` assertions.
  - Replace the restore half with: `POST …/{b}/restore` returns 404, and public ids equal `[a, c]`.
- [ ] **Step 2: Run it and see it fail** (restore answers 200).
- [ ] **Step 3: Remove the server pieces.** Tests PASS.
- [ ] **Step 4: Update the client and the smoke check.** Rename it `精彩片段: bad link is caught, ↑↓ reorders, delete removes the row`. Assert the row count drops by one and the toast has no `復原` button.
- [ ] **Step 5: Verify**: typecheck, build:mock, smoke PASS. **Commit**: `feat: deleting a Reel no longer offers 復原`

### Task 6: R6, stop 單堂課

**Files:**
- Server:
  - `appsettings.json`: delete the `{ Size 1, Price 1500, Trial true }` package (leave 4 and 8; check `appsettings.Development.json` too)
  - `Endpoints/StudentEndpoints.cs:198-200`: replace the eligibility check with `if (pkg.Trial) return Problems.Of(409, "trial_removed", "已停止提供單堂課。");`
  - `Endpoints/PublicAuthEndpoints.cs` `/me`: delete the `trialAvailable` query
  - `Contracts/Dtos.cs`: drop `TrialAvailable` from `MeDto`; drop `ConsultationCompleted` from the student-detail DTO (line 30); delete `ConsultationCompletedRequest`
  - `Endpoints/TeacherEndpoints.cs:137`: delete `PATCH /api/teacher/students/{id}/consultation` and the line 88 field
  - `Data/Entities.cs:41-42`: the `ClassType` default becomes `LessonType.Private`; update the doc comment. This is a C# initializer only, with no model change and no migration.
  - `Services/BookingService.cs:408` stays: it guards undo of an old trial payment.
- Client:
  - `pages/student.tsx`:
    - ~361: the no-credits text drops the `me.trialAvailable` branch and keeps the 堂數已用完 branch.
    - ~782: `packages = studio.data?.packages ?? []`.
    - ~810-811: always `購買新方案` and its caption.
    - ~817: the label is `${p.size} 堂`.
    - Keep ~864, the history row's `p.trial ? '單堂課 · ' : ''`.
  - `pages/teacher-students.tsx`:
    - The `EditStudentSheet` class-type radios are `(['private', 'group'] as const)`.
    - Delete the 已完成諮詢 checkbox (~519) and `useSetConsultationCompleted`.
    - `unchanged` compares only `classType`.
  - `pages/teacher.tsx:324-326` (PackagesSheet): drop the `p.trial` branches.
  - `lib/queries.ts`: delete `useSetConsultationCompleted`.
  - `lib/types.ts`: drop `trialAvailable` (Me), `consultationCompleted` (StudentDetail), and `trial` on the studio `packages` item. Keep `trial` on `Payment`.
  - `mocks/` (`handlers.ts`, `db.ts`): `STUDIO.packages = [{ size: 4, price: 3200 }, { size: 8, price: 6200 }]`; the purchase handler answers 409 `trial_removed` `已停止提供單堂課。` when the package is trial; drop `trialAvailable`, `consultationCompleted` and the consultation route.
  - `lib/legal.ts:169`: replace the first sentence with exactly `方案與價格以「堂數與付款」頁面顯示為準（目前：4 堂、8 堂）。`. The other sentences stay.
- Tests:
  - `BackendTests.cs:301-360`: delete `Single_lesson_requires_teacher_confirmed_consultation_regardless_of_class_type`, `Consultation_form_and_account_approval_do_not_unlock_single_lesson` and `Pending_student_cannot_buy_even_after_consultation_is_confirmed`.
  - `client/e2e/smoke.mjs:183` and `:338-363`.

- [ ] **Step 1: Write the failing server tests** in `BackendTests`:
  - `Single_lesson_is_refused_even_if_config_still_lists_it`: a factory subclass (or `WithWebHostBuilder`) adds `Studio:Packages:2:Size=1`, `:Price=1500`, `:Trial=true`. An active student uploads with `size: 1`. Assert 409 and problem `code == "trial_removed"`, `detail == "已停止提供單堂課。"`.
  - `Unknown_package_size_is_400`: default config, `size: 1`, answers 400 `請選擇方案。`.
  - `Trial_class_type_student_can_be_set_to_private`: `app.Student(type: LessonType.Trial)`, then `PATCH …/class-type {classType:"private"}` answers 204, and that student's earlier trial lesson still serialises `type == "trial"`.
  - `Consultation_endpoint_is_gone`: `PATCH /api/teacher/students/{id}/consultation` answers 404.
  - `New_sign_up_defaults_to_private`: register, then the DB row has `ClassType == LessonType.Private`.
- [ ] **Step 2: Run them and see them fail.** Expected: 409 `trial_not_available` instead of `trial_removed`, 204 from the consultation endpoint, and `Trial` as the default.
- [ ] **Step 3: Make the server changes.** Delete the three old tests. `dotnet test server/IrisStudio.slnx` PASS.
- [ ] **Step 4: Make the client, mock and legal changes.**
- [ ] **Step 5: Rewrite the smoke checks.**
  - Line 183: `getByRole('radio', { name: /單堂課/ }).count() === 0` stays as the assertion, renamed to `quota: no 單堂課 package`.
  - Replace the 338-363 check with `single lesson is gone`:
    - The quota page radios are exactly `4 堂` and `8 堂`.
    - The teacher 編輯 sheet has radios `一對一` and `團體課`, and no checkbox named `/已完成諮詢/`.
    - `(await me(p)).trialAvailable === undefined`.
- [ ] **Step 6: Verify**: typecheck, build:mock, smoke PASS. `grep -rn "trialAvailable\|consultationCompleted\|ConsultationCompleted" client/src server/IrisStudio.Api --include=*.ts* --include=*.cs` prints nothing outside `Migrations/` and `Data/Entities.cs`.
- [ ] **Step 7: Update the docs** (FEATURES, FLOW, BACKEND, PRD mentions of 單堂課 purchase), then **Commit**: `feat: stop selling 單堂課; past ones still display`. The commit body says: "lib/legal.ts 服務條款 sentence changed — needs the user's review."

---

**After Task 6:** stop. Show the user the six commits and the legal-text change before Plan 2 (P0–P2) starts.
