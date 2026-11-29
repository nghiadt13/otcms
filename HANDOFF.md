# HANDOFF: fix/def2-a-auth-admin (R4-03, R4-07)

Stopped early on coordinator request (quota). Backend compiles; no unit test has been run; frontend not changed.

## Status per bug

| Bug | Status | Notes |
|---|---|---|
| R4-03 Admin locks doctor with OPEN visit | Backend done, unit tests written, NOT run | Guard in `StaffAccountAdminServiceImpl.deactivate` |
| R4-07 two tabs refresh, family revoked | Backend done, tests written, NOT run. Frontend NOT started | Grace window in `AuthSessionServiceImpl.rotate` |

### R4-03 details
- `StaffAccountAdminServiceImpl.deactivate`: after the existing `STATUS_UNCHANGED` check, for `AccountType.DOCTOR` only, asks `DoctorProfileIdentityQueryService.findDoctorProfileId(accountId)` and then the existing visit port `VisitDoctorActiveCareReadService.findActiveVisits(profileId)`. Non-empty means 409. No new port was needed.
- `StaffAccountAdminException.Reason.DOCTOR_HAS_OPEN_VISIT` maps to 409, code `ACCOUNT_HAS_OPEN_VISIT`, message = R3 MSG-42 text (UC08 E2), in `StaffAccountAdminApiExceptionHandler`.
- Activation and other roles unchanged. A doctor without a staff profile is not blocked.

### R4-07 details (backend)
- `AuthSessionServiceImpl.rotate`: if the presented token is revoked with reason `ROTATED` and `now < revokedAt + 30s` (`ROTATION_REUSE_GRACE`), it throws `AUTHENTICATION_FAILED` (401) and does NOT revoke the family. Any other reuse still runs `revokeFamily(..., "TOKEN_REUSE")`.
- The grace path issues no tokens.

## Files touched (repo-relative, under `backend/src/`)
Main:
- `main/java/fu/fa26/sep490/g58/otcms_be/auth/exception/StaffAccountAdminException.java`
- `main/java/fu/fa26/sep490/g58/otcms_be/auth/exception/StaffAccountAdminApiExceptionHandler.java`
- `main/java/fu/fa26/sep490/g58/otcms_be/auth/service/impl/StaffAccountAdminServiceImpl.java`
- `main/java/fu/fa26/sep490/g58/otcms_be/auth/service/impl/AuthSessionServiceImpl.java`

Tests:
- `test/java/fu/fa26/sep490/g58/otcms_be/auth/service/impl/Kan27StaffAccountServiceTest.java` (constructor updated; 2 new tests)
- `test/java/fu/fa26/sep490/g58/otcms_be/auth/Kan27StaffAccountControllerTest.java` (CSV row for the new reason)
- `test/java/fu/fa26/sep490/g58/otcms_be/auth/service/impl/AuthSessionServiceImplTest.java`: the reuse-after-grace test is now parameterized over 30/31/600s (it used a 10s-old rotation, which is now inside the grace window). New: within-grace test (0/5/29s). New: LOGOUT-within-grace still revokes the family.
- `test/java/fu/fa26/sep490/g58/otcms_be/auth/T006PostgresIntegrationTest.java`: the old test asserted that a concurrent replay revokes everything. Renamed to `concurrentRefreshAllowsAtMostOneRotationAndKeepsWinnerSession` (winner's session survives). New: `replayOfRotatedTokenAfterGraceWindowRevokesFamily`. Needs local Postgres (`@LocalPostgresTest`), not run.

Frontend, not touched yet: `frontend/src/lib/auth/authSession.ts`, `frontend/src/lib/auth/authSession.test.ts`.

## Verification so far
- Backend: `./mvnw -q -o test-compile` in `backend/`, no errors (main and test sources compile).
- Backend unit tests: NOT run.
- Frontend: nothing run.

## What is left (concrete steps)
1. Backend tests, from `backend/`: `./mvnw -q -o test -Dtest='Kan27StaffAccountServiceTest,Kan27StaffAccountControllerTest,AuthSessionServiceImplTest'`. Fix failures, if any.
2. R4-07 frontend, `frontend/src/lib/auth/authSession.ts` near lines 196-210:
   - Add `runRefreshExclusively(task)`: if `navigator.locks` exists, return `navigator.locks.request("otcms-auth-refresh", task)`; otherwise `task()`.
   - `refreshSession()`: `refreshing ??= runRefreshExclusively(requestRefresh).finally(() => { refreshing = null; });`
   - No extra logic is needed for "another tab already refreshed": the waiting tab sends its request after the lock is granted, so the browser sends the rotated cookie.
3. Frontend tests in `authSession.test.ts`: install a fake `navigator.locks` (FIFO queue via `Object.defineProperty`, removed in `afterEach`); simulate two tabs with `vi.resetModules()` plus a dynamic import; fake backend with single-use refresh tokens and a shared cookie that is read when the request starts. Assert both refreshes succeed, the lock name is `otcms-auth-refresh`, and no 401 occurs.
4. Frontend checks, from `frontend/`: `npx tsc --noEmit -p .`, `npx vitest run src/lib/auth/authSession.test.ts`, `npx eslint src/lib/auth/authSession.ts src/lib/auth/authSession.test.ts`.
5. Not run here: `T006PostgresIntegrationTest` (needs local Postgres, and the DB is shared).
6. Live defense specs to re-run after rebuild: `12 › ACC-01` (R4-03) and `12 › AUTH-01` (R4-07).

## Open questions
1. R4-03 scope. The guard blocks only IN_PROGRESS care on an OPEN visit. That is the state that gets stuck: close needs the IN_PROGRESS assignment's doctor, and transfer is refused in IN_EXAMINATION. It does NOT block doctors whose queue rows are WAITING, ABSENT or AWAITING_CONCLUSION (receptionist can transfer those), or CALLED (staff must mark ABSENT first). The brief said "attending doctor of any OPEN visit". Confirm whether to widen it.
2. R4-03 race. `deactivate` is not serialized with visit start or transfer. The fix would be `CoordinationGuardService.acquire()` for doctors, plus mapping `CoordinationGuardUnavailableException` in `StaffAccountAdminApiExceptionHandler` (today every RuntimeException there becomes 500). Not done, to keep the change small.
3. Error code. `DOCTOR_HAS_OPEN_VISIT` / `ACCOUNT_HAS_OPEN_VISIT` uses the MSG-42 text. The existing `STATUS_UNCHANGED` has the same text under `ACCOUNT_STATUS_UNCHANGED`. Reuse it directly if preferred.
4. Two existing tests changed because they asserted the old reuse behaviour: `AuthSessionServiceImplTest` (the 10s case) and the `T006PostgresIntegrationTest` concurrent-refresh test. Please review.
5. Grace trade-off. A stolen token replayed within 30s of rotation gets 401 but no longer kills the family. It cannot mint tokens. Confirm this is acceptable.
