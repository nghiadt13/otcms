package fu.fa26.sep490.g58.otcms_be.staff;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.assertThrows;

import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.notification.model.NotificationMessages;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.ShiftUnavailabilityDtos;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffUnavailabilityService;
import fu.fa26.sep490.g58.otcms_be.support.LocalPostgresTest;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;

@SpringBootTest
@LocalPostgresTest
class StaffUnavailabilityNotificationAtomicityPostgresTest {
    @Autowired JdbcTemplate jdbc;
    @Autowired StaffUnavailabilityService requests;

    @Test
    void notificationInsertFailureRollsBackRequestAndAudit() {
        FailureFixture fixture = fixture("notification");
        jdbc.execute("create function phase7_reject_shift_notification() returns trigger language plpgsql as $$ "
                + "begin if new.type = '" + NotificationMessages.SHIFT_UNAVAILABILITY_SUBMITTED
                + "' then raise exception 'phase7 notification insert failure'; end if; return new; end; $$");
        jdbc.execute("create trigger phase7_reject_shift_notification before insert on notifications "
                + "for each row execute function phase7_reject_shift_notification()");

        try {
            RuntimeException failure = assertThrows(RuntimeException.class, () -> submit(fixture));
            assertTrue(causeContains(failure, "phase7 notification insert failure"));
            assertNoCommittedWorkflow(fixture);
        } finally {
            cleanup(fixture, "phase7_reject_shift_notification");
        }
    }

    @Test
    void auditInsertFailureRollsBackRequestBeforeAnyNotificationIsStored() {
        FailureFixture fixture = fixture("audit");
        jdbc.execute("create function phase7_reject_shift_audit() returns trigger language plpgsql as $$ "
                + "begin if new.action = 'SHIFT_UNAVAILABILITY_REQUESTED' then "
                + "raise exception 'phase7 audit insert failure'; end if; return new; end; $$");
        jdbc.execute("create trigger phase7_reject_shift_audit before insert on audit_logs "
                + "for each row execute function phase7_reject_shift_audit()");

        try {
            RuntimeException failure = assertThrows(RuntimeException.class, () -> submit(fixture));
            assertTrue(causeContains(failure, "phase7 audit insert failure"));
            assertNoCommittedWorkflow(fixture);
        } finally {
            cleanup(fixture, "phase7_reject_shift_audit");
        }
    }

    private FailureFixture fixture(String label) {
        UUID staffAccountId = createAccount("DOCTOR", label);
        UUID adminAccountId = createAccount("ADMIN", label);
        UUID profileId = UUID.randomUUID();
        jdbc.update("insert into staff_profiles (is_doctor,id,account_id,display_name,specialties,qualifications,"
                        + "biography,consultation_information) values (true,?,?, 'Phase 7 atomicity doctor','','','','')",
                profileId, staffAccountId);
        return new FailureFixture(staffAccountId, adminAccountId, profileId);
    }

    private UUID createAccount(String type, String label) {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into accounts (id,normalized_email,account_type,status,created_at,updated_at) "
                        + "values (?,?,?,'ACTIVE',now(),now())",
                id, "phase7-" + label + "-" + id + "@example.test", type);
        return id;
    }

    private void submit(FailureFixture fixture) {
        Instant start = Instant.now().plusSeconds(86400);
        requests.create(new AuthenticatedAccount(fixture.staffAccountId(), AccountRole.DOCTOR, UUID.randomUUID()),
                new ShiftUnavailabilityDtos.CreateRequest(start, start.plusSeconds(3600), "Bận việc riêng"));
    }

    private void assertNoCommittedWorkflow(FailureFixture fixture) {
        assertEquals(0, jdbc.queryForObject("select count(*) from admin_requests where staff_profile_id=?",
                Integer.class, fixture.profileId()));
        assertEquals(0, jdbc.queryForObject("select count(*) from audit_logs where actor_account_id=? "
                + "and action='SHIFT_UNAVAILABILITY_REQUESTED'", Integer.class, fixture.staffAccountId()));
        assertEquals(0, jdbc.queryForObject("select count(*) from notifications where recipient_account_id=? "
                + "and type=?", Integer.class, fixture.adminAccountId(),
                NotificationMessages.SHIFT_UNAVAILABILITY_SUBMITTED));
    }

    private void cleanup(FailureFixture fixture, String trigger) {
        jdbc.execute("drop trigger if exists " + trigger + " on "
                + (trigger.equals("phase7_reject_shift_notification") ? "notifications" : "audit_logs"));
        jdbc.execute("drop function if exists " + trigger + "()");
        jdbc.update("delete from staff_profiles where id=?", fixture.profileId());
        jdbc.update("delete from accounts where id in (?,?)", fixture.staffAccountId(), fixture.adminAccountId());
    }

    private static boolean causeContains(Throwable failure, String text) {
        for (Throwable cause = failure; cause != null; cause = cause.getCause()) {
            if (cause.getMessage() != null && cause.getMessage().contains(text)) return true;
        }
        return false;
    }

    private record FailureFixture(UUID staffAccountId, UUID adminAccountId, UUID profileId) { }
}
