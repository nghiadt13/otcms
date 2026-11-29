# HANDOFF: R4-05 approved lab result correction (BR-47)

Worktree: `D:\Education\SEP490-FALL2026\wt\def2-l-lab-correction`, branch `fix/def2-l-lab-correction`.
State: WIP, not pushed, not merged. Base commit: `9195e04a`.

## Status per bug ID

- **R4-05, 500 part**: DONE before this task, not changed. `GET result-draft` after approval returns 409 MSG-42 (`LaboratoryDraftServiceImpl.initialize`). Do not change it.
- **R4-05, correction flow (BR-47)**: PARTLY DONE.
  - Backend: written and committed. Main sources compile. Unit tests written but NOT run.
  - Frontend: NOT STARTED.

## Backend (written, tests not run)

- `POST /api/v1/laboratory/orders/{orderId}/result-corrections`, body `{ reason: string, values: LaboratoryResultValue[] (1..200) }`. Role LAB_TECHNICIAN (class-level `@PreAuthorize`). Returns 200 `{ values: [...] }`.
- Checks, in order:
  1. Technician assigned to the order's room: 403 MSG-40 / 404 MSG-41 (via `latest()`).
  2. `labStatus` must be `RESULT_AVAILABLE`: else 409 MSG-42.
  3. Visit must be OPEN (`VisitClinicalCareContextService.findClinicalCareContext(...).visitOpen()`): else 409 MSG-42.
  4. Reason null or blank: 400 MSG-39.
  5. Values: count must equal the approved values, no null row, and `LaboratoryResultValidation.readyForRelease` must hold (unit, reference range, abnormal flag per row): else 400 MSG-39.
- Effect: `DiagnosticReportJpaEntity.correctLaboratoryReport` replaces `lab_values` in place on the COMPLETED row. No new version row. The approval stamp is kept.
- Audit: `AuditLogWriter` row with action `CORRECT_RESULT`, recordType `SERVICE_ORDER`, actorType `LAB_TECHNICIAN`, `correctionReason` = trimmed reason, `beforeState` / `afterState` = `{ values: [...] }`.
- Notify: `NotificationPublisher`, type `LAB_RESULT`, title "Kết quả xét nghiệm đã được sửa". Recipient is the current responsible doctor (`responsibleDoctorProfileId`). Falls back to `order.requestingDoctorId` when no doctor holds the visit.
- `LaboratoryCollectionServiceImpl` has a new 14th constructor argument (`VisitClinicalCareContextService visits`). The legacy 11-arg overload passes nulls; nothing in the code calls it.

## Files touched (all committed on this branch)

- backend/src/main/java/fu/fa26/sep490/g58/otcms_be/clinical/controller/LaboratoryCollectionController.java (record `ResultCorrectionRequest`, `correctResult`)
- backend/src/main/java/fu/fa26/sep490/g58/otcms_be/clinical/service/LaboratoryCollectionService.java (`correct`)
- backend/src/main/java/fu/fa26/sep490/g58/otcms_be/clinical/service/impl/LaboratoryCollectionServiceImpl.java (`correct`, constructor, field `visits`)
- backend/src/main/java/fu/fa26/sep490/g58/otcms_be/diagnostic/model/entity/DiagnosticReportJpaEntity.java (`correctLaboratoryReport`)
- backend/src/main/java/fu/fa26/sep490/g58/otcms_be/diagnostic/service/LaboratoryDraftService.java (`correct`)
- backend/src/main/java/fu/fa26/sep490/g58/otcms_be/diagnostic/service/impl/LaboratoryDraftServiceImpl.java (`correct`)
- backend/src/test/java/fu/fa26/sep490/g58/otcms_be/clinical/LaboratoryCollectionServiceImplTest.java (4 new tests; constructor updated)
- backend/src/test/java/fu/fa26/sep490/g58/otcms_be/diagnostic/service/LaboratoryDraftServiceImplTest.java (1 new test)
- HANDOFF.md (this file)

## Test commands and last results

Run from the `backend` folder. In PowerShell, use `Push-Location` plus `.\mvnw.cmd`. The Bash tool refused long commands on this machine.

- `.\mvnw.cmd -q -o compile`: PASS (exit 0), after the backend edits.
- `.\mvnw.cmd -q -o test -Dtest='LaboratoryCollectionServiceImplTest,LaboratoryDraftServiceImplTest' -Dsurefire.failIfNoSpecifiedTests=false`: NOT RUN. Maven rejected the command line (`Unknown lifecycle phase ".failIfNoSpecifiedTests=false"`), so neither test-compile nor the tests ran. Rerun WITHOUT the `-Dsurefire...` flag. The new test code is unverified.
- Frontend `npx tsc --noEmit -p .`, `npx vitest run ...`, `npx eslint ...`: NOT RUN (frontend not started).

## What is left (concrete steps)

1. Rerun the two backend test classes (command above). If a new test fails, fix only what this change caused. Report any failure that predates the change.
2. Frontend, under `frontend/src/features/laboratory/components/`:
   a. `LaboratoryResultDraft.tsx`: add prop `approved?: boolean`. When true, load `GET .../result` instead of `.../result-draft`, and start with `issued = true`. In the approved state show a "Sửa kết quả" button. Clicking it shows the same value fieldsets (enabled), a required "Lý do sửa" `Input`, "Lưu sửa kết quả" (disabled while the reason is blank, a value is invalid, a unit or range is blank, or abnormal is null) and "Hủy" (reload).
      - Submit: `apiRequest` POST `.../result-corrections` with `JSON.stringify({ reason: reason.trim(), values })`.
      - Success: set `values` from the response, `notifySuccess("MSG-45")`, close the form.
      - Failure: `notifyError(error)` (from `@/lib/messages/notify`).
      - Hide "Lưu bản nháp" when `issued`. Heading: "Kết quả xét nghiệm đã gửi bác sĩ" when `issued`.
   b. `LaboratoryOrders.tsx`, `CollectionActions`: render `LaboratoryResultDraft` for `status === "COLLECTED" || status === "RESULT_AVAILABLE"`, with `approved={status === "RESULT_AVAILABLE"}`. Also the header badge near "Đã lấy mẫu": show "Đã có kết quả" for `RESULT_AVAILABLE`.
   c. `LaboratoryResultDraft.test.tsx`: add cases:
      - approved mode loads `/result`;
      - the reason is required;
      - success posts `{reason, values}` and toasts "Thông tin cận lâm sàng đã được cập nhật.";
      - a 409 MSG-42 shows the MSG-42 text as the first argument of `toast.error`.
      Clear the toast mocks in a `beforeEach`. Note that `notify.ts` passes a second argument to `toast.error`.
   d. From `frontend/`: `npx tsc --noEmit -p .`, `npx vitest run src/features/laboratory/components/LaboratoryResultDraft.test.tsx`, `npx eslint` on the two touched files.
3. Commit the final state with a conventional message and no AI mention. Do not push or merge.
4. Send the diff to Long, who owns the lab module (bug list: "gửi diff cho Long xem").

## Open questions

1. Scope: the bug list (29/11, section 0) puts the correction flow under "Trả lời bằng lời" ("sửa nếu còn thời gian"). This branch implements it because the coordinator asked. Confirm it should be merged, and that Long reviews it.
2. Visit status in the frontend: the lab order DTO has no `visitStatus`, so "Sửa kết quả" shows for every approved result. The server returns 409 MSG-42 for a closed visit. Adding `visitStatus` would touch the lab today-list service, which another agent owns. Not done.
3. Notify target: the responsible doctor, falling back to the requesting doctor. Confirm this is the intended "attending doctor".
4. Validation: corrections require unit, reference range and abnormal flag per row (`readyForRelease`, same as approval). This is stricter than draft save (`validDraft`). Confirm.
