package fu.fa26.sep490.g58.otcms_be.staff;

import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.support.LocalPostgresTest;
import java.sql.Timestamp;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import java.util.ArrayList;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@LocalPostgresTest
class ShiftBatchPostgresIntegrationTest {
    private static final ZoneId CLINIC_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    private final List<UUID> createdAccounts = new ArrayList<>();
    private final List<UUID> createdProfiles = new ArrayList<>();
    private final List<UUID> createdRooms = new ArrayList<>();

    @AfterEach
    void removeFixtures() {
        for (UUID profileId : createdProfiles) jdbc.update("delete from work_shifts where staff_profile_id=?", profileId);
        for (UUID profileId : createdProfiles) jdbc.update("delete from staff_profiles where id=?", profileId);
        for (UUID accountId : createdAccounts) jdbc.update("delete from accounts where id=?", accountId);
        for (UUID roomId : createdRooms) jdbc.update("delete from rooms where id=?", roomId);
    }

    @Test
    void bulkCreateIsIdempotentAndRollsBackTheWholeBatchOnConflict() throws Exception {
        UUID admin = createAccount("ADMIN", "p3-bulk-admin");
        UUID receptionistAccount = createAccount("RECEPTIONIST", "p3-bulk-staff");
        UUID staffId = createProfile(receptionistAccount, false, "Phase 3 receptionist");
        UUID roomId = createRoom("RECEPTION", "P3-R-" + UUID.randomUUID().toString().substring(0, 8));
        UUID templateId = template("MORNING");
        LocalDate monday = nextMonday();
        String body = bulkBody(List.of(
                assignment(staffId, roomId, monday, templateId),
                assignment(staffId, roomId, monday.plusDays(2), templateId)));

        mvc.perform(post("/api/v1/admin/staff-shifts/bulk").with(admin(admin)).with(csrf())
                        .contentType("application/json").content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.createdCount").value(2))
                .andExpect(jsonPath("$.duplicateCount").value(0))
                .andExpect(jsonPath("$.items[0].outcome").value("CREATED"));

        mvc.perform(post("/api/v1/admin/staff-shifts/bulk").with(admin(admin)).with(csrf())
                        .contentType("application/json").content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.createdCount").value(0))
                .andExpect(jsonPath("$.duplicateCount").value(2))
                .andExpect(jsonPath("$.items[0].outcome").value("DUPLICATE"));

        String conflictBody = bulkBody(List.of(
                assignment(staffId, roomId, monday.plusDays(4), templateId),
                "{\"staffId\":\"%s\",\"roomId\":\"%s\",\"date\":\"%s\",\"startTime\":\"08:00\",\"endTime\":\"11:00\"}"
                        .formatted(staffId, roomId, monday.plusDays(2))));
        mvc.perform(post("/api/v1/admin/staff-shifts/bulk").with(admin(admin)).with(csrf())
                        .contentType("application/json").content(conflictBody))
                .andExpect(status().isConflict());

        assertEquals(2, jdbc.queryForObject("select count(*) from work_shifts where staff_profile_id=?", Integer.class, staffId));
    }

    @Test
    void copyWeekCopiesDoctorAndStaffShiftsAndCanBeRepeatedSafely() throws Exception {
        UUID admin = createAccount("ADMIN", "p3-copy-admin");
        UUID doctorAccount = createAccount("DOCTOR", "p3-copy-doctor");
        UUID staffAccount = createAccount("RECEPTIONIST", "p3-copy-staff");
        UUID doctorId = createProfile(doctorAccount, true, "Phase 3 doctor");
        UUID staffId = createProfile(staffAccount, false, "Phase 3 receptionist");
        UUID examinationRoom = createRoom("EXAMINATION", "P3-E-" + UUID.randomUUID().toString().substring(0, 8));
        UUID receptionRoom = createRoom("RECEPTION", "P3-R-" + UUID.randomUUID().toString().substring(0, 8));
        UUID templateId = template("MORNING");
        LocalDate sourceMonday = nextMonday().plusWeeks(4);
        LocalDate targetMonday = sourceMonday.plusWeeks(1);

        String seedBody = bulkBody(List.of(
                assignment(doctorId, examinationRoom, sourceMonday, templateId),
                assignment(staffId, receptionRoom, sourceMonday, templateId),
                overnightAssignment(doctorId, examinationRoom, sourceMonday.plusDays(2))));
        mvc.perform(post("/api/v1/admin/staff-shifts/bulk").with(admin(admin)).with(csrf())
                        .contentType("application/json").content(seedBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.createdCount").value(3));

        String copyBody = """
                {"sourceWeekStart":"%s","targetWeekStart":"%s"}
                """.formatted(sourceMonday, targetMonday);
        mvc.perform(post("/api/v1/admin/staff-shifts/copy-week").with(admin(admin)).with(csrf())
                        .contentType("application/json").content(copyBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.createdCount").value(3))
                .andExpect(jsonPath("$.duplicateCount").value(0));

        mvc.perform(post("/api/v1/admin/staff-shifts/copy-week").with(admin(admin)).with(csrf())
                        .contentType("application/json").content(copyBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.createdCount").value(0))
                .andExpect(jsonPath("$.duplicateCount").value(3));

        assertEquals(4, jdbc.queryForObject("select count(*) from work_shifts where staff_profile_id=?", Integer.class, doctorId));
        assertEquals(2, jdbc.queryForObject("select count(*) from work_shifts where staff_profile_id=?", Integer.class, staffId));
        assertEquals(6, jdbc.queryForObject("select count(*) from work_shifts where staff_profile_id in (?,?)", Integer.class, doctorId, staffId));
        LocalDate copiedOvernightEnd = jdbc.queryForObject(
                "select ends_at from work_shifts where staff_profile_id=? and starts_at>=? and starts_at<? order by starts_at desc limit 1",
                (rs, row) -> rs.getTimestamp(1).toInstant().atZone(CLINIC_ZONE).toLocalDate(), doctorId,
                Timestamp.from(targetMonday.atStartOfDay(CLINIC_ZONE).toInstant()),
                Timestamp.from(targetMonday.plusWeeks(1).atStartOfDay(CLINIC_ZONE).toInstant()));
        assertEquals(targetMonday.plusDays(3), copiedOvernightEnd);
    }

    private UUID createAccount(String type, String label) {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into accounts (id,normalized_email,account_type,status,created_at,updated_at) "
                        + "values (?,?,?,'ACTIVE',now(),now())", id, label + "-" + id + "@example.test", type);
        createdAccounts.add(id);
        return id;
    }

    private UUID createProfile(UUID accountId, boolean doctor, String name) {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into staff_profiles (is_doctor,id,account_id,display_name,specialties,qualifications,biography,consultation_information) "
                        + "values (?,?,?,?,?,?,?,?)", doctor, id, accountId, name, "", "", "", "");
        createdProfiles.add(id);
        return id;
    }

    private UUID createRoom(String type, String code) {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into rooms (id,room_code,display_label,room_type) values (?,?,?,?)", id, code, code, type);
        createdRooms.add(id);
        return id;
    }

    private UUID template(String code) {
        return jdbc.queryForObject("select id from shift_templates where code=?", UUID.class, code);
    }

    private LocalDate nextMonday() {
        LocalDate date = LocalDate.now(CLINIC_ZONE).plusDays(7);
        return date.with(java.time.temporal.TemporalAdjusters.nextOrSame(DayOfWeek.MONDAY));
    }

    private String assignment(UUID staffId, UUID roomId, LocalDate date, UUID templateId) {
        return "{\"staffId\":\"%s\",\"roomId\":\"%s\",\"date\":\"%s\",\"shiftTemplateId\":\"%s\"}"
                .formatted(staffId, roomId, date, templateId);
    }

    private String overnightAssignment(UUID staffId, UUID roomId, LocalDate date) {
        return "{\"staffId\":\"%s\",\"roomId\":\"%s\",\"date\":\"%s\",\"startTime\":\"22:00\",\"endTime\":\"06:00\",\"endDayOffset\":1}"
                .formatted(staffId, roomId, date);
    }

    private String bulkBody(List<String> assignments) {
        return "{\"items\":[" + String.join(",", assignments) + "]}";
    }

    private RequestPostProcessor admin(UUID accountId) {
        AuthenticatedAccount principal = new AuthenticatedAccount(accountId, AccountRole.ADMIN, UUID.randomUUID());
        return authentication(new UsernamePasswordAuthenticationToken(principal, null,
                List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))));
    }
}
