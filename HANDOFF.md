# HANDOFF: def2 queue and orders fixes (branch fix/def2-q-queue-orders)

Status: backend done for all four bugs. Frontend changes for two bugs not started. Nothing pushed or merged.

## Status per bug ID

| Bug | Status | Notes |
|---|---|---|
| Q-09 visit progress while ABSENT | Backend done, frontend not started | Absent exam row gives no number and no reception position; exam queue reports status ABSENT |
| R4-15 readiness for result review | Done (backend) | Readiness = every non-cancelled order of the visit has RESULTS_AVAILABLE, at least one order |
| Cancel cause on clinical-service-orders cancellation | Backend done, frontend partly | Optional `cause` passed through to the execution cancel; billing unchanged |
| Lab technician today list shows cancelled orders | Done (backend) | Cancelled service orders dropped from `today()` |

## Files touched (committed in `wip(queue): backend fixes for Q-09, R4-15, cancel cause, lab list`)

Backend main (`backend/src/main/java/fu/fa26/sep490/g58/otcms_be/`):
- `visit/service/impl/VisitReceptionReadServiceImpl.java`: `progress(row)` reads `examAbsent = "ABSENT".equals(row[10])`. When absent, the reception position is not used (`activeWalkInEntry` gets `&& !examAbsent`), and `examQueue` becomes `QueueInfo(null, "ABSENT", row[11], 0, false)` if no exam queue entry was found.
- `clinical/service/impl/ClinicalOrderingServiceImpl.java`: `isLatestRoundReadyForReview` now uses `orders.findByVisitId(visitId)` (all rounds, non-cancelled). `cancelPendingPayment` takes a `CancellationCause`; null becomes `CLINIC_UNABLE`; `cancelUnstartedImagingRequest` passes `cause.name()` to `executions.cancel`.
- `clinical/service/ClinicalOrderingService.java`: `cancelPendingPayment(UUID, UUID, String, CancellationCause)`.
- `clinical/controller/ClinicalServiceOrderCancellationController.java`: `CancellationRequest(reason, CancellationCause cause)`, cause optional.
- `clinical/service/impl/LaboratoryQueueServiceImpl.java`: `today()` filters `ServiceOrderStatus.CANCELLED` after `findAllById`; returns empty when nothing is left.

Backend tests (`backend/src/test/java/fu/fa26/sep490/g58/otcms_be/`):
- `visit/VisitProgressAuthorizationTest.java`: fixture `row()` widened to the 12 columns of `findProgress` (the old 9-element array would throw on `row[10]` now that it is read unconditionally); new test `absentExamPatientHasNoNumberAndNoReceptionPositionButIsMarkedAbsent`.
- `clinical/ClinicalOrderingServiceImplTest.java`: replaced `readinessUsesOnlyLatestRoundAndIgnoresCancelledOrders` and `latestRoundMustHaveAtLeastOneEffectiveOrder` with `readinessCoversEveryRoundOfTheVisitAndIgnoresCancelledOrders` and `readinessNeedsAtLeastOneEffectiveOrderInTheVisit`.
- `clinical/ClinicalOrderCancellationTest.java`: all calls pass a cause; new tests for PATIENT_DECLINED on an imaging request, absent cause defaulting to CLINIC_UNABLE, and unpaid orders with PATIENT_DECLINED.
- `clinical/LaboratoryQueueServiceImplTest.java` (new): cancelled order excluded even when its lab row is still ASSIGNED; list empty when every order is cancelled.

Frontend: nothing changed yet.

## What is left (concrete steps)

1. Q-09 frontend. File `frontend/src/features/clinic-visits/components/visitTimelineModel.ts`:
   - In `buildVisitTimeline`, when `progress.examQueue?.status === "ABSENT"`, make the exam step text an absent message (proposed: "Bạn đã bị đánh vắng ở hàng khám. Hãy báo lễ tân để được xếp lại hàng.") with state `active` and no number.
   - In `chooseNextAction`, when the exam is absent (and nothing is being called), return kind `warning`, title "Bạn đã bị đánh vắng", detail "Hãy báo lễ tân để được quay lại hàng khám.".
   - Add cases to `visitTimelineModel.test.ts`. Today an absent patient gets the generic "Chưa có số thứ tự khám" text: no number is shown, but no absent message either.
   - `VisitQueueStatus` / `ticketOfProgress` need no change (they return null when `queueNumber` is null).
2. Cancel cause frontend. File `frontend/src/features/doctor-exam/api/doctorExamLiveOrders.ts`, `cancelOrder`, non-imaging branch (around line 286-289): change the body from `JSON.stringify({ reason })` to `JSON.stringify({ reason, cause })`. Add an assertion for the body in `frontend/src/features/doctor-exam/api/doctorExamLiveApi.test.ts` (the `cancelOrder` tests around line 566).
   - `CancelOrderDialog.tsx` already shows the two choices ("Bệnh nhân từ chối" / "Phòng khám không thực hiện được ...") for paid orders. Nothing to add there.
3. Frontend checks after steps 1-2: `cd frontend && npx tsc --noEmit -p .`, `npx vitest run <touched test files>`, `npx eslint <touched files>`. None of these has been run.
4. Optional cleanup: `ClinicalOrderingServiceImpl.rounds` is now unused (kept so the constructor and Spring wiring do not change). Remove it in a follow-up if wanted.

## Test commands and last results

- Backend compile: `cd backend && ./mvnw -q -o compile`. Result: exit 0.
- Backend unit tests (touched classes): `cd backend && ./mvnw -q -o test -Dtest=ClinicalOrderingServiceImplTest,ClinicalOrderCancellationTest,LaboratoryQueueServiceImplTest,VisitProgressAuthorizationTest`. Result: exit 0. ClinicalOrderCancellationTest 12/12, ClinicalOrderingServiceImplTest 21/21, LaboratoryQueueServiceImplTest 2/2, VisitProgressAuthorizationTest 11/11. Total 46, 0 failures, 0 errors.
- Not run: full backend suite, Postgres integration tests, any frontend command, `next dev`/`next build`, DB.

## Open questions

1. R4-15 scope: the brief says all rounds of the visit. The bug list's wording is "rounds not yet reviewed". With "all rounds", an old order that is never performed blocks the return-for-review callback for good. Confirm which one to ship.
2. Cancel UI: `cancellable` is false for paid lab orders and for paid orders without a diagnostic request, so the clinical-service-orders endpoint is reached from the UI only for unpaid orders. Paid imaging requests already send `cause` to `/imaging-requests/{id}/cancellations`. Should paid unassigned orders become cancellable in the UI? That is outside this brief.
3. Absent message wording for the patient: no R3 text found for it. The proposed text in step 1 needs an OK.
