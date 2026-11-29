# HANDOFF: def2-p-patient-appt (R4-11, BR-22, R4-06)

Branch: fix/def2-p-patient-appt. Worktree: D:\Education\SEP490-FALL2026\wt\def2-p-patient-appt. HEAD at start: 9195e04a.

## Status

Analysis is done for all three bugs. No code was changed and no test was run, so there is nothing to compile-check. The only commit from this session is this HANDOFF.md.

| Bug | Status | Note |
|---|---|---|
| R4-11 / BR-14: same CCCD on two profiles | NOT STARTED (design done) | service-level check, no migration |
| BR-22: patient reschedule | NOT STARTED (design done) | BE guard in service, FE button removed |
| R4-06: unlink dependent with future bookings | NOT STARTED (design done) | BE 409 MSG-42, FE copy hint |

Files touched: none yet.

## Plan 1: R4-11 (BR-14) unique national ID

Backend, in the auth module:
- `auth/repository/PatientProfileRepository.java`: add two JPQL count queries.
  - `select count(p) from PatientProfileJpaEntity p where trim(p.nationalId) = :nationalId` (method `countByNationalId`)
  - same plus `and p.id <> :profileId` (method `countByNationalIdExcept`)
- `auth/service/PatientProfileDirectory.java`: add `boolean nationalIdTaken(String nationalId, UUID exceptProfileId);`
- `auth/service/impl/PatientProfileDirectoryServiceImpl.java`: implement. Trim the input; blank or null returns false; `exceptProfileId == null` uses `countByNationalId`, otherwise `countByNationalIdExcept`; result is `> 0`.

Call sites and the code each one reuses:
1. `patient/service/impl/PatientProfileServiceImpl.java` create (around l.133): after `duplicateExists`, `if (profiles.nationalIdTaken(record.nationalId(), null)) throw new PatientProfileException("PATIENT_PROFILE_DUPLICATE");` gives 409 MSG-18.
2. Same file, update (around l.165): add `coordinationGuard.acquire();`, then `nationalIdTaken(record.nationalId(), patientProfileId)` with the same DUPLICATE. Update currently takes no guard.
3. `patient/service/impl/MyPatientProfileServiceImpl.java` create (around l.52): after `duplicateExists`, `throw new MyPatientProfileException(DUPLICATE)` gives 409 MSG-08.
4. Same file, update (around l.72): `guard.acquire()` plus `nationalIdTaken(validated.nationalId(), existing.id())` with DUPLICATE.
5. `patient/service/impl/DependentProfileServiceImpl.java` `prepareAdd` (around l.70), inside the `candidates.isEmpty()` branch before `profiles.create`: `if (profiles.nationalIdTaken(input.nationalId(), null)) throw unavailable();` gives 409 MSG-21.
6. Same file, `update` (around l.234): `nationalIdTaken(input.nationalId(), profileId)` with `unavailable()`.
7. `DependentAddOtpServiceImpl` has no direct write; it ends in `dependents.add()`, so it is covered by 5.

Do not add the check to the candidates branch (a matched profile is linked, not created). Do not add it to the OTP `request()` either (it would wrongly block legitimate links). Do not throw `PatientProfileException` from the dependent service: `CareRelationshipExceptionHandler` maps it to 400 MSG-17.

Tests:
- `PatientProfileServiceTest`: create duplicate gives PATIENT_PROFILE_DUPLICATE with no create call; update duplicate gives the same with no update call; updating the same profile passes and verifies `exceptProfileId == id`.
- `MyPatientProfileServiceImplTest`: create and update duplicates give `Reason.DUPLICATE`; own-profile update is allowed (CCCD "012345678901" is in the existing fixture).
- `patient/service/impl/DependentProfileServiceImplTest` and `patient/DependentProfileServiceTest`: add and update duplicates give CARE_LINK_NOT_AVAILABLE.
- Optional: directory impl with a mocked repository (trim, blank returns false, self is excluded).

Mocks default to false, and existing update tests use a null national ID, so existing tests should keep passing.

## Plan 2: BR-22 patient cannot reschedule

Backend:
- `appointment/service/impl/RescheduleAppointmentServiceImpl.java`, first statement of `reschedule()`: `if (command != null && command.actor() == RescheduleAppointmentCommand.Actor.PATIENT) throw new AppointmentBookingException("ACCESS_DENIED");`. This gives 403 MSG-50 via `AppointmentBookingExceptionHandler` and `AppointmentMsgCodes`. The Receptionist and Admin path is unchanged.
- The patient branches below the guard (`isPatient`, `AuthorizePatientProfileService`, `invoicePaidStatus`, `rescheduleCounts`) become dead. They are left in place to keep the patch surgical. This is a cleanup item.
- `AppointmentBookingController.reschedule` is unchanged (`@PreAuthorize` still lists ROLE_PATIENT, so the service decides).

Backend tests, `src/test/.../appointment/RescheduleAppointmentServiceImplT024Test.java`:
- Replace `patientCannotRescheduleUnpaidBookingAndNothingIsWritten` (l.147-158, expects APPOINTMENT_NOT_CHANGEABLE) with an ACCESS_DENIED test that covers a paid and an unpaid booking. Verify that guard, auth, slots and `appointments.reschedule` are never called.
- Delete `patientCanReschedulePaidBookingWithoutReasonWithinTwoTimesAndTwoHourDeadline` (l.160-185, asserts success), `patientRescheduleRejectsMaxCountReachedUnderTwoHoursAndSameSlot` (l.187-217, obsolete) and `patientOfAnotherProfileGetsNotFoundBeforeTheSelfRescheduleRule` (l.219-229, obsolete).
- The receptionist tests stay as they are.
- `AppointmentControllerRescheduleContractTest` uses a patient principal with a mocked service. It still compiles and should pass. It is not a permission test, so it is not changed.

Frontend (files named in the brief):
- `features/appointments/components/portal/PatientAppointmentActions.tsx`: remove the `onRequestReschedule` prop, `canReschedule`, the "Đổi lịch hẹn" button, and the header comment (l.8-10, "tối đa 2 lần").
- `features/appointments/components/portal/PatientAppointmentDetail.tsx`: remove `rescheduleOpen`, `loadRescheduleSlots` (and `useCallback` if unused), `maxReschedules`, `remainingReschedules`, `canSelfReschedule`, `reschedulesLeft`, the `RescheduleAppointmentDialog` block (l.154-167), and the imports `getMyRescheduleSlots`, `rescheduleMyAppointment`, `RescheduleAppointmentDialog`. Rewrite `paidNote` (l.95-97) without "đổi lịch tối đa 2 lần" or "tự đổi lịch". For example: canCancel gives "Nếu hủy lịch, phí khám đã thanh toán sẽ không được hoàn lại. Cần đổi giờ hoặc hỗ trợ hoàn tiền, vui lòng liên hệ quầy lễ tân."; otherwise "Đã quá hạn tự hủy lịch (ít nhất 2 giờ trước giờ hẹn). ...".
- `features/appointments/api/patientAppointmentLiveApi.ts`: in `allowedActionsOf` (l.91-114), remove the reschedule push (l.110-111) and rewrite the comment (l.91-96). Keep the exports `getMyRescheduleSlots` and `rescheduleMyAppointment`, because `patientAppointmentSource.ts` re-exports them and that file is outside the brief list.
- `features/appointments/api/patientAppointmentApi.ts` (mock stand-in): in `allowedActionsOf` (l.57-80), remove the reschedule push and the `remainingReschedules` param; update the call in `withPatient` (l.85-113). Keep the exported names `getMyRescheduleSlots` (l.291-326) and `rescheduleMyAppointment` (l.328-363), because source.ts types the union of both modules. Make both refuse with `mockFail(403, "MSG-50")` (`mockFail` returns `never`, so no return is needed). Remove imports that become unused (check `BOOKING_DOCTORS`, `doctorById`, `RACE_APPOINTMENT_ID`, `rescheduleStoredAppointment`, `vnIsoAt`, `RescheduleSlot`). `patientRescheduleCounts` is then never incremented.

Frontend tests:
- `api/appointmentFeeRegistry.test.ts` l.104-120: expect `["cancel"]` and retitle "chỉ còn Đổi lịch".
- `api/patientAppointmentApi.test.ts` l.144-152: expect `["cancel"]`.
- `api/patientAppointmentCancelApi.test.ts`: the describe at l.123-160 (`rescheduleMyAppointment`) now expects a 403 MSG-50 refusal. Imports at l.8 and l.10 are kept if the functions are still used.
- `api/patientAppointmentLiveApi.test.ts`: l.133-143 expect `["cancel"]`; l.227 expects `["cancel"]`.
- `components/portal/PatientAppointmentDetail.test.tsx`: l.142-210 drop the "Đổi lịch hẹn" assertions and the reschedule test (l.188-210); l.394-410 expect text `/Đã quá hạn tự hủy lịch/` and no reschedule button.

## Plan 3: R4-06 unlink with future bookings

Backend:
- `appointment/service/AppointmentMutationImpactService.java`: add `boolean hasUpcomingLiveBookings(UUID patientProfileId);`
- `appointment/service/impl/AppointmentMutationImpactServiceImpl.java`: implement with `occupancy.countUpcomingLiveBookingsForPatient(id, clock.instant()) > 0`, `@Transactional(readOnly = true)`.
- `appointment/repository/AppointmentOccupancyRepository.java`: native query `select count(*) from appointments a where a.patient_profile_id = :patientProfileId and a.start_time > :now and (a.status in ('CONFIRMED','CHECKED_IN') or (a.status = 'AWAITING_PAYMENT' and a.payment_deadline > :now))`. The query uses `:now` twice; confirm it binds at runtime.
- `patient/service/impl/DependentProfileServiceImpl.java`: add `AppointmentMutationImpactService bookings` as the last constructor parameter (plus import). `unlink()` (l.241-247): after `guard.acquire()`, `var link = confirmed(actor, profileId); if (bookings.hasUpcomingLiveBookings(profileId)) throw new CareRelationshipException("CARE_LINK_HAS_UPCOMING_BOOKINGS"); save(link.revoke(actor, clock.instant()));`
- `patient/exception/CareRelationshipExceptionHandler.java`: status switch gives 409 for CARE_LINK_HAS_UPCOMING_BOOKINGS; `msgCodeFor` maps it to "MSG-42"; `problem()` message for "MSG-42" is "Không thể thực hiện thao tác này với trạng thái hiện tại.".
- Constructor call sites in tests need the new last argument `mock(AppointmentMutationImpactService.class)`: `patient/service/impl/DependentProfileServiceImplTest.java` l.71-72 and `patient/DependentProfileServiceTest.java` l.39-42.
- Tests: in `DependentProfileServiceImplTest`, unlink is blocked when `hasUpcomingLiveBookings` returns true (CARE_LINK_HAS_UPCOMING_BOOKINGS, and `links.saveAndFlush` never called). Allowed when false: the existing test at l.320 uses the default, so stub false explicitly.

Frontend:
- `features/patient-profiles/components/UnlinkProfileDialog.tsx`: for non-self profiles, add to the description (l.76-82): "Nếu người này còn lịch hẹn sắp tới, hãy hủy các lịch hẹn đó trước khi bỏ gắn." No logic change is needed. A 409 with code MSG-42 already reaches the toast through `notifyError` and `messageFromError`, because APP_MESSAGES has MSG-42.

## Outside the brief file list (coordinator must handle or confirm)
- `features/appointments/components/DoctorAppointmentDetailSheet.tsx` l.263-271 shows doctors "Đã đổi lịch x / 2 lần · Còn n lần" from the BE count fields. It becomes misleading because the count is always 0.
- `features/appointments/api/patientAppointmentSource.ts` re-exports `getMyRescheduleSlots` and `rescheduleMyAppointment`. Delete them in a cleanup with the live and mock functions.
- `features/appointments/types/patientAppointment.ts`: `PatientAppointmentAction` still includes "reschedule", and the count field comments say "tối đa 2".
- Backend response fields `patientRescheduleCount`, `remainingReschedules` and `maxPatientReschedules` are still produced (`AppointmentBookingController`, `AppointmentQueryController`).

## Test commands (NOT RUN YET)
- Backend, from `backend/`: `./mvnw -q -o compile`, then `./mvnw -q -o test -Dtest='PatientProfileServiceTest,MyPatientProfileServiceImplTest,DependentProfileServiceImplTest,DependentProfileServiceTest,RescheduleAppointmentServiceImplT024Test,AppointmentControllerRescheduleContractTest'`
- Frontend, from `frontend/`: `npx tsc --noEmit -p .`, `npx vitest run <touched test files>`, `npx eslint <touched files>`
- Last results: none. No code changed; nothing compiled or tested by this agent.

## Open questions
1. Reusing MSG-18 for a receptionist CCCD duplicate (its text is about identifying the profile) and MSG-08 for a self profile: acceptable, or should there be a dedicated code?
2. Dependent add and update duplicates use MSG-21: acceptable?
3. Unlink is blocked by CONFIRMED or CHECKED_IN future bookings and by live AWAITING_PAYMENT holds. Confirm that the caregiver can cancel the dependent's bookings (`CancelAppointmentServiceImpl` patient authorization), so the 409 is actionable.
4. Add-dependent via OTP reports a duplicate only at the verify step, after the email was sent. Acceptable?
5. `DependentProfileServiceImpl.revoke(actor, linkId)` (RevokeCareRelationshipService) has no caller and is left unguarded. Guard it if it ever becomes reachable.
6. Existing integration tests (e.g. `PatientProfileT007PostgresIntegrationTest`) may create two profiles with the same CCCD and expect 201. Not yet grepped; check before running the suite.
7. No DB unique index (per brief), so legacy duplicates remain. The check is race-safe only through the `CoordinationGuardService` lock; updates now take the lock too.
8. Cleanup candidates: the dead patient branches in `RescheduleAppointmentServiceImpl`, the `AuthorizePatientProfileService` dependency, and the reschedule counts. `GET reschedule-availability` still answers patients (read only); consider 403 for patients too.
