package fu.fa26.sep490.g58.otcms_be.staff;

import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.staff.repository.StaffShiftAdminRepository;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffShiftAdminService;
import fu.fa26.sep490.g58.otcms_be.support.LocalPostgresTest;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Uses only the dedicated test database; all fixtures are rolled back after each test. */
@SpringBootTest
@AutoConfigureMockMvc
@LocalPostgresTest
@Transactional
class ShiftSlotCancellationPostgresTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired StaffShiftAdminRepository shifts;
    @Autowired StaffShiftAdminService service;

    static Stream<Arguments> cancellationCases() {
        return Stream.of("DOCTOR", "RECEPTIONIST").flatMap(role -> Stream.of(
                Arguments.of(role, 0, 3, 1),
                Arguments.of(role, 1, 3, 2),
                Arguments.of(role, 2, 3, 1),
                Arguments.of(role, 0, 1, 0)));
    }

    @ParameterizedTest
    @MethodSource("cancellationCases")
    void cancellationRetainsHistoryAndFreesOnlyCancelledInterval(
            String role, int offsetHours, int shiftDurationHours, int expectedActive) throws Exception {
        UUID adminId = account("ADMIN");
        UUID staffAccount = account(role);
        UUID staffId = profile(staffAccount, role.equals("DOCTOR"));
        UUID roomId = room(role.equals("DOCTOR") ? "EXAMINATION" : "RECEPTION");
        UUID shiftId = UUID.randomUUID();
        Instant start = Instant.now().plus(7, ChronoUnit.DAYS).truncatedTo(ChronoUnit.HOURS);
        Instant finish = start.plus(shiftDurationHours, ChronoUnit.HOURS);
        jdbc.update("insert into work_shifts (id,staff_profile_id,room_id,starts_at,ends_at) values (?,?,?,?,?)",
                shiftId, staffId, roomId, Timestamp.from(start), Timestamp.from(finish));
        Instant cancelStart = start.plus(offsetHours, ChronoUnit.HOURS);
        Instant cancelEnd = cancelStart.plus(1, ChronoUnit.HOURS);

        mvc.perform(post("/api/v1/admin/staff-shifts/{id}/slots/cancel", shiftId)
                        .with(authentication(auth(adminId, AccountRole.ADMIN))).with(csrf())
                        .contentType("application/json")
                        .content("{\"startsAt\":\"%s\",\"endsAt\":\"%s\"}".formatted(cancelStart, cancelEnd)))
                .andExpect(status().is2xxSuccessful());

        assertEquals(1, jdbc.queryForObject("select count(*) from work_shifts where staff_profile_id=? and segment_status='CANCELLED'", Integer.class, staffId));
        assertEquals(expectedActive, jdbc.queryForObject("select count(*) from work_shifts where staff_profile_id=? and segment_status='ACTIVE'", Integer.class, staffId));
        assertEquals(1, jdbc.queryForObject("select count(distinct origin_shift_id) from work_shifts where staff_profile_id=?", Integer.class, staffId));
        assertEquals(expectedActive, shifts.findStaffShiftsOverlapping(staffId, start, finish).size());
        if (role.equals("RECEPTIONIST")) {
            var day = start.atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toLocalDate();
            assertEquals(expectedActive, service.listForAccount(day, day.plusDays(1), staffAccount, role).size());
        }
        assertFalse(shifts.existsOverlappingShift(staffId, roomId, cancelStart, cancelEnd, null));
        if (expectedActive > 0) {
            Instant activeProbe = offsetHours == 0 ? cancelEnd : start;
            assertTrue(shifts.existsOverlappingShift(staffId, roomId, activeProbe, activeProbe.plus(30, ChronoUnit.MINUTES), null));
        }
        // The database exclusion constraints must also allow reassignment of the freed interval.
        jdbc.update("insert into work_shifts (id,staff_profile_id,room_id,starts_at,ends_at) values (?,?,?,?,?)",
                UUID.randomUUID(), staffId, roomId, Timestamp.from(cancelStart), Timestamp.from(cancelEnd));
    }

    @ParameterizedTest
    @ValueSource(strings = {"DOCTOR", "RECEPTIONIST"})
    void restoringCancelledSlotChecksConflictsAndKeepsTheRecord(String role) throws Exception {
        UUID adminId = account("ADMIN");
        UUID staffId = profile(account(role), role.equals("DOCTOR"));
        UUID roomId = room(role.equals("DOCTOR") ? "EXAMINATION" : "RECEPTION");
        UUID shiftId = UUID.randomUUID();
        Instant start = Instant.now().plus(7, ChronoUnit.DAYS).truncatedTo(ChronoUnit.HOURS);
        jdbc.update("insert into work_shifts (id,staff_profile_id,room_id,starts_at,ends_at,segment_status) values (?,?,?,?,?,'CANCELLED')",
                shiftId, staffId, roomId, Timestamp.from(start), Timestamp.from(start.plus(1, ChronoUnit.HOURS)));
        mvc.perform(post("/api/v1/admin/staff-shifts/{id}/slots/restore", shiftId)
                        .with(authentication(auth(adminId, AccountRole.ADMIN))).with(csrf()))
                .andExpect(status().isNoContent());
        assertEquals("ACTIVE", jdbc.queryForObject("select segment_status from work_shifts where id=?", String.class, shiftId));
        assertTrue(shifts.existsOverlappingShift(staffId, roomId, start, start.plus(1, ChronoUnit.HOURS), null));
        UUID conflictId = UUID.randomUUID();
        jdbc.update("insert into work_shifts (id,staff_profile_id,room_id,starts_at,ends_at,segment_status) values (?,?,?,?,?,'CANCELLED')",
                conflictId, staffId, roomId, Timestamp.from(start), Timestamp.from(start.plus(1, ChronoUnit.HOURS)));
        mvc.perform(post("/api/v1/admin/staff-shifts/{id}/slots/restore", conflictId)
                        .with(authentication(auth(adminId, AccountRole.ADMIN))).with(csrf()))
                .andExpect(status().isConflict());
        assertEquals("CANCELLED", jdbc.queryForObject("select segment_status from work_shifts where id=?", String.class, conflictId));
    }

    @Test
    void cancellingMiddleSlotStillAllowsReassigningRemainingSegment() throws Exception {
        UUID adminId = account("ADMIN");
        UUID source = profile(account("RECEPTIONIST"), false);
        UUID target = profile(account("RECEPTIONIST"), false);
        UUID roomId = room("RECEPTION");
        UUID shiftId = UUID.randomUUID();
        Instant start = Instant.now().plus(7, ChronoUnit.DAYS).truncatedTo(ChronoUnit.HOURS);
        jdbc.update("insert into work_shifts (id,staff_profile_id,room_id,starts_at,ends_at) values (?,?,?,?,?)",
                shiftId, source, roomId, Timestamp.from(start), Timestamp.from(start.plus(3, ChronoUnit.HOURS)));
        mvc.perform(post("/api/v1/admin/staff-shifts/{id}/slots/cancel", shiftId)
                        .with(authentication(auth(adminId, AccountRole.ADMIN))).with(csrf()).contentType("application/json")
                        .content("{\"startsAt\":\"%s\",\"endsAt\":\"%s\"}".formatted(start.plus(1, ChronoUnit.HOURS), start.plus(2, ChronoUnit.HOURS))))
                .andExpect(status().is2xxSuccessful());
        UUID lastSegment = jdbc.queryForObject("select id from work_shifts where staff_profile_id=? and segment_status='ACTIVE' and starts_at=?",
                UUID.class, source, Timestamp.from(start.plus(2, ChronoUnit.HOURS)));
        mvc.perform(post("/api/v1/admin/staff-shifts/{id}/slots/reassign", lastSegment)
                        .with(authentication(auth(adminId, AccountRole.ADMIN))).with(csrf()).contentType("application/json")
                        .content("{\"startsAt\":\"%s\",\"endsAt\":\"%s\",\"targetStaffId\":\"%s\"}"
                                .formatted(start.plus(2, ChronoUnit.HOURS), start.plus(3, ChronoUnit.HOURS), target)))
                .andExpect(status().is2xxSuccessful());
        assertEquals(1, jdbc.queryForObject("select count(*) from work_shifts where staff_profile_id=? and segment_status='CANCELLED'", Integer.class, source));
        assertEquals(1, shifts.findStaffShiftsOverlapping(source, start, start.plus(3, ChronoUnit.HOURS)).size());
        assertEquals(1, shifts.findStaffShiftsOverlapping(target, start, start.plus(3, ChronoUnit.HOURS)).size());
    }

    @ParameterizedTest
    @ValueSource(strings = {"DOCTOR", "RECEPTIONIST"})
    void cancellingAnOngoingSlotKeepsTheElapsedPortion(String role) throws Exception {
        UUID adminId = account("ADMIN");
        UUID staffAccount = account(role);
        UUID staffId = profile(staffAccount, role.equals("DOCTOR"));
        UUID roomId = room(role.equals("DOCTOR") ? "EXAMINATION" : "RECEPTION");
        UUID shiftId = UUID.randomUUID();
        Instant start = Instant.now().minus(30, ChronoUnit.MINUTES).truncatedTo(ChronoUnit.SECONDS);
        Instant end = start.plus(1, ChronoUnit.HOURS);
        jdbc.update("insert into work_shifts (id,staff_profile_id,room_id,starts_at,ends_at) values (?,?,?,?,?)",
                shiftId, staffId, roomId, Timestamp.from(start), Timestamp.from(end));
        Instant before = Instant.now();
        mvc.perform(post("/api/v1/admin/staff-shifts/{id}/slots/cancel", shiftId)
                        .with(authentication(auth(adminId, AccountRole.ADMIN))).with(csrf())
                        .contentType("application/json")
                        .content("{\"startsAt\":\"%s\",\"endsAt\":\"%s\"}".formatted(start, end)))
                .andExpect(status().is2xxSuccessful());
        Instant after = Instant.now();
        Instant boundary = jdbc.queryForObject("select starts_at from work_shifts where staff_profile_id=? and segment_status='CANCELLED'",
                (rs, row) -> rs.getTimestamp(1).toInstant(), staffId);
        assertFalse(boundary.isBefore(before.minusMillis(1)));
        assertFalse(boundary.isAfter(after));
        assertEquals(boundary, jdbc.queryForObject("select ends_at from work_shifts where staff_profile_id=? and segment_status='ACTIVE'",
                (rs, row) -> rs.getTimestamp(1).toInstant(), staffId));
    }

    @Test
    void nonAdminCannotCancelAnotherStaffShift() throws Exception {
        UUID staffAccount = account("RECEPTIONIST");
        UUID staffId = profile(staffAccount, false);
        UUID roomId = room("RECEPTION");
        UUID shiftId = UUID.randomUUID();
        Instant start = Instant.now().plus(7, ChronoUnit.DAYS).truncatedTo(ChronoUnit.HOURS);
        jdbc.update("insert into work_shifts (id,staff_profile_id,room_id,starts_at,ends_at) values (?,?,?,?,?)",
                shiftId, staffId, roomId, Timestamp.from(start), Timestamp.from(start.plus(1, ChronoUnit.HOURS)));
        mvc.perform(post("/api/v1/admin/staff-shifts/{id}/slots/cancel", shiftId)
                        .with(authentication(auth(staffAccount, AccountRole.RECEPTIONIST))).with(csrf())
                        .contentType("application/json")
                        .content("{\"startsAt\":\"%s\",\"endsAt\":\"%s\"}".formatted(start, start.plus(1, ChronoUnit.HOURS))))
                .andExpect(status().isForbidden());
        assertEquals("ACTIVE", jdbc.queryForObject("select segment_status from work_shifts where id=?", String.class, shiftId));
    }

    private UUID account(String role) {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into accounts (id,normalized_email,account_type,status,created_at,updated_at) values (?,?,?,'ACTIVE',now(),now())",
                id, id + "@example.test", role);
        return id;
    }

    private UUID profile(UUID accountId, boolean doctor) {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into staff_profiles (is_doctor,id,account_id,display_name,specialties,qualifications,biography,consultation_information) values (?,?,?,?,?,?,?,?)",
                doctor, id, accountId, "Test staff", "", "", "", "");
        return id;
    }

    private UUID room(String type) {
        UUID id = UUID.randomUUID();
        String code = "CANCEL-" + id.toString().substring(0, 8);
        jdbc.update("insert into rooms (id,room_code,display_label,room_type) values (?,?,?,?)", id, code, code, type);
        return id;
    }

    private UsernamePasswordAuthenticationToken auth(UUID accountId, AccountRole role) {
        return new UsernamePasswordAuthenticationToken(new AuthenticatedAccount(accountId, role, UUID.randomUUID()), null,
                List.of(new SimpleGrantedAuthority("ROLE_" + role.name())));
    }
}
