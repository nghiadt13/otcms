package fu.fa26.sep490.g58.otcms_be.staff;

import fu.fa26.sep490.g58.otcms_be.appointment.model.SlotAvailabilityRequest;
import fu.fa26.sep490.g58.otcms_be.appointment.model.SlotServiceContext;
import fu.fa26.sep490.g58.otcms_be.appointment.service.GenerateAvailableSlotsService;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.service.ServiceDoctorAssignmentQueryService;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffAvailabilityProviderQueryService;
import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.support.LocalPostgresTest;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.transaction.annotation.Transactional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@LocalPostgresTest
@Transactional
class ShiftTemplatePostgresIntegrationTest {
    private static final ZoneId CLINIC_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired GenerateAvailableSlotsService generateSlots;
    @Autowired ServiceDoctorAssignmentQueryService assignments;
    @Autowired StaffAvailabilityProviderQueryService availabilityProviders;

    @Test
    void adminTemplateUpdateFlowsThroughShiftAssignmentSnapshotsAndAvailability() throws Exception {
        UUID adminId = createAccount("ADMIN", "p2-admin");
        UUID doctorAccountId = createAccount("DOCTOR", "p2-doctor");
        UUID receptionistAccountId = createAccount("RECEPTIONIST", "p2-receptionist");
        UUID doctorId = UUID.randomUUID();
        UUID receptionistId = UUID.randomUUID();
        UUID roomId = UUID.randomUUID();
        UUID receptionRoomId = UUID.randomUUID();
        UUID serviceId = UUID.randomUUID();
        UUID templateId = jdbc.queryForObject("select id from shift_templates where code='MORNING'", UUID.class);
        assertNotNull(templateId);

        jdbc.update("insert into staff_profiles (is_doctor,id,account_id,display_name,specialties,qualifications,biography,consultation_information) "
                        + "values (true,?,?, 'Phase 2 doctor','','','','')", doctorId, doctorAccountId);
        jdbc.update("update staff_profiles set publicly_visible=true, accepting_new_bookings=true, in_active_directory=true "
                        + "where id=?", doctorId);
        jdbc.update("insert into staff_profiles (is_doctor,id,account_id,display_name,specialties,qualifications,biography,consultation_information) "
                        + "values (false,?,?, 'Phase 2 receptionist','','','','')", receptionistId, receptionistAccountId);
        jdbc.update("insert into rooms (id,room_code,display_label,room_type) values (?,?,?,'EXAMINATION')",
                roomId, "P2-" + roomId.toString().substring(0, 8), "Phase 2 room");
        jdbc.update("insert into rooms (id,room_code,display_label,room_type) values (?,?,?,'RECEPTION')",
                receptionRoomId, "P2-R-" + receptionRoomId.toString().substring(0, 8), "Phase 2 reception");
        jdbc.update("insert into clinic_services (id,name,description,duration_minutes,buffer_minutes,online_bookable,active) "
                        + "values (?, 'Phase 2 service', '', 30, 0, true, true)", serviceId);
        jdbc.update("insert into doctor_services (doctor_profile_id,service_id,active) values (?,?,true)", doctorId, serviceId);
        assertTrue(availabilityProviders.findAcceptingDoctorsInActiveDirectory().stream()
                .anyMatch(provider -> provider.doctorProfileId().equals(doctorId)));
        assertTrue(assignments.findActiveDoctorProfileIds(serviceId).contains(doctorId));

        mvc.perform(get("/api/v1/admin/shift-templates").with(admin(adminId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(3));

        mvc.perform(put("/api/v1/admin/shift-templates/{id}", templateId).with(admin(adminId)).with(csrf())
                        .contentType("application/json").content(templateUpdate("07:10:00", "12:00:00", 30, 30, true, 0)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.startsAtLocal").value("07:10:00"))
                .andExpect(jsonPath("$.version").value(1));

        mvc.perform(put("/api/v1/admin/shift-templates/{id}", templateId).with(admin(adminId)).with(csrf())
                        .contentType("application/json").content(templateUpdate("07:10:00", "12:00:00", 30, 30, true, 0)))
                .andExpect(status().isConflict());

        LocalDate shiftDate = LocalDate.now(CLINIC_ZONE).plusDays(2);
        Instant startsAt = shiftDate.atTime(7, 10).atZone(CLINIC_ZONE).toInstant();
        Instant endsAt = shiftDate.atTime(12, 0).atZone(CLINIC_ZONE).toInstant();
        String createShift = """
                {"startsAt":"%s","endsAt":"%s","roomId":"%s","shiftTemplateId":"%s"}
                """.formatted(startsAt, endsAt, roomId, templateId);
        mvc.perform(post("/api/v1/admin/doctors/{doctorId}/shifts", doctorId).with(admin(adminId)).with(csrf())
                        .contentType("application/json").content(createShift))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.shiftTemplateId").value(templateId.toString()))
                .andExpect(jsonPath("$.bookingPublished").value(false));
        UUID doctorShiftId = jdbc.queryForObject("select id from work_shifts where staff_profile_id=?", UUID.class,
                doctorId);
        mvc.perform(get("/api/v1/admin/doctors/{doctorId}/shifts/{shiftId}/slots", doctorId, doctorShiftId)
                        .with(admin(adminId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.bookingPublished").value(false))
                .andExpect(jsonPath("$.counts.available").value(0))
                .andExpect(jsonPath("$.counts.unpublished").value(8))
                .andExpect(jsonPath("$.slots[0].status").value("UNPUBLISHED"));
        mvc.perform(get("/api/v1/staff/appointments/availability").with(receptionist(receptionistAccountId))
                        .param("serviceId", serviceId.toString()).param("from", shiftDate.toString())
                        .param("to", shiftDate.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.slots").isEmpty());

        String createReceptionShift = """
                {"date":"%s","startTime":"07:10:00","endTime":"12:00:00","staffId":"%s","roomId":"%s","shiftTemplateId":"%s"}
                """
                .formatted(shiftDate, receptionistId, receptionRoomId, templateId);
        mvc.perform(post("/api/v1/admin/staff-shifts").with(admin(adminId)).with(csrf())
                        .contentType("application/json").content(createReceptionShift))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.shiftTemplateId").value(templateId.toString()));

        var persisted = jdbc.queryForMap("select starts_at, ends_at, shift_template_id, "
                        + "slot_duration_minutes_snapshot, end_buffer_minutes_snapshot "
                        + "from work_shifts where staff_profile_id=?", doctorId);
        assertEquals(Timestamp.from(startsAt), persisted.get("starts_at"));
        assertEquals(Timestamp.from(endsAt), persisted.get("ends_at"));
        assertEquals(templateId, persisted.get("shift_template_id"));
        assertEquals(30, persisted.get("slot_duration_minutes_snapshot"));
        assertEquals(30, persisted.get("end_buffer_minutes_snapshot"));
        var persistedReceptionShift = jdbc.queryForMap("select shift_template_id, "
                        + "slot_duration_minutes_snapshot, end_buffer_minutes_snapshot "
                        + "from work_shifts where staff_profile_id=?", receptionistId);
        assertEquals(templateId, persistedReceptionShift.get("shift_template_id"));
        assertEquals(30, persistedReceptionShift.get("slot_duration_minutes_snapshot"));
        assertEquals(30, persistedReceptionShift.get("end_buffer_minutes_snapshot"));

        mvc.perform(put("/api/v1/admin/shift-templates/{id}", templateId).with(admin(adminId)).with(csrf())
                        .contentType("application/json").content(templateUpdate("07:10:00", "12:00:00", 15, 0, true, 1)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.version").value(2));

        var slots = generateSlots.generate(new SlotAvailabilityRequest(Set.of(doctorId), shiftDate, shiftDate,
                SlotServiceContext.current(serviceId, Duration.ofMinutes(30), Duration.ZERO)));
        assertTrue(slots.isEmpty(), "An unpublished doctor shift must not offer appointment slots");
        mvc.perform(post("/api/v1/admin/doctors/{doctorId}/shifts/{shiftId}/publish", doctorId, doctorShiftId)
                        .with(admin(adminId)).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.bookingPublished").value(true));
        mvc.perform(get("/api/v1/admin/doctors/{doctorId}/shifts/{shiftId}/slots", doctorId, doctorShiftId)
                        .with(admin(adminId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.bookingPublished").value(true))
                .andExpect(jsonPath("$.counts.available").value(8))
                .andExpect(jsonPath("$.counts.unpublished").value(0));
        slots = generateSlots.generate(new SlotAvailabilityRequest(Set.of(doctorId), shiftDate, shiftDate,
                SlotServiceContext.current(serviceId, Duration.ofMinutes(30), Duration.ZERO)));
        List<Instant> expectedStarts = java.util.stream.IntStream.range(0, 8)
                .mapToObj(index -> startsAt.plus(Duration.ofMinutes(index * 30L))).toList();
        assertEquals(expectedStarts, slots.stream().map(slot -> slot.startTime()).toList());
        mvc.perform(get("/api/v1/staff/appointments/availability").with(receptionist(receptionistAccountId))
                        .param("serviceId", serviceId.toString()).param("from", shiftDate.toString())
                        .param("to", shiftDate.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.slots.length()").value(8));

        mvc.perform(put("/api/v1/admin/shift-templates/{id}", templateId).with(admin(adminId)).with(csrf())
                        .contentType("application/json").content(templateUpdate("07:10:00", "12:00:00", 15, 0, false, 2)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false));

        LocalDate secondDate = shiftDate.plusDays(1);
        String inactiveShift = """
                {"startsAt":"%s","endsAt":"%s","roomId":"%s","shiftTemplateId":"%s"}
                """.formatted(secondDate.atTime(7, 10).atZone(CLINIC_ZONE).toInstant(),
                secondDate.atTime(12, 0).atZone(CLINIC_ZONE).toInstant(), roomId, templateId);
        mvc.perform(post("/api/v1/admin/doctors/{doctorId}/shifts", doctorId).with(admin(adminId)).with(csrf())
                        .contentType("application/json").content(inactiveShift))
                .andExpect(status().isNotFound());
        String inactiveReceptionShift = """
                {"date":"%s","startTime":"07:10:00","endTime":"12:00:00","staffId":"%s","roomId":"%s","shiftTemplateId":"%s"}
                """
                .formatted(secondDate, receptionistId, receptionRoomId, templateId);
        mvc.perform(post("/api/v1/admin/staff-shifts").with(admin(adminId)).with(csrf())
                        .contentType("application/json").content(inactiveReceptionShift))
                .andExpect(status().isNotFound());

        mvc.perform(put("/api/v1/admin/shift-templates/{id}", templateId).with(admin(adminId)).with(csrf())
                        .contentType("application/json")
                        .content(templateUpdate("23:00:00", "07:00:00", 30, 30, true, 3, 1)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.endDayOffset").value(1));
        LocalDate overnightDate = shiftDate.plusDays(3);
        String overnightReceptionShift = """
                {"date":"%s","startTime":"23:00:00","endTime":"07:00:00","staffId":"%s","roomId":"%s","shiftTemplateId":"%s"}
                """.formatted(overnightDate, receptionistId, receptionRoomId, templateId);
        mvc.perform(post("/api/v1/admin/staff-shifts").with(admin(adminId)).with(csrf())
                        .contentType("application/json").content(overnightReceptionShift))
                .andExpect(status().isCreated());
        var persistedOvernightReception = jdbc.queryForMap(
                "select starts_at, ends_at from work_shifts where staff_profile_id=? and starts_at>=?",
                receptionistId, Timestamp.from(overnightDate.atStartOfDay(CLINIC_ZONE).toInstant()));
        assertEquals(Timestamp.from(overnightDate.atTime(23, 0).atZone(CLINIC_ZONE).toInstant()),
                persistedOvernightReception.get("starts_at"));
        assertEquals(Timestamp.from(overnightDate.plusDays(1).atTime(7, 0).atZone(CLINIC_ZONE).toInstant()),
                persistedOvernightReception.get("ends_at"));

        assertEquals(1, jdbc.queryForObject("select count(*) from work_shifts where staff_profile_id=?", Integer.class, doctorId));
        assertEquals(2, jdbc.queryForObject("select count(*) from work_shifts where staff_profile_id=?", Integer.class, receptionistId));
        assertEquals(30, jdbc.queryForObject("select slot_duration_minutes_snapshot from work_shifts where staff_profile_id=?",
                Integer.class, doctorId));
        assertEquals(30, jdbc.queryForObject("select end_buffer_minutes_snapshot from work_shifts where staff_profile_id=?",
                Integer.class, doctorId));
        assertEquals(30, jdbc.queryForObject("select slot_duration_minutes_snapshot from work_shifts where staff_profile_id=? order by starts_at limit 1",
                Integer.class, receptionistId));
        assertEquals(30, jdbc.queryForObject("select end_buffer_minutes_snapshot from work_shifts where staff_profile_id=? order by starts_at limit 1",
                Integer.class, receptionistId));
        assertFalse(slots.isEmpty());
    }

    private UUID createAccount(String type, String label) {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into accounts (id,normalized_email,account_type,status,created_at,updated_at) "
                        + "values (?,?,?,'ACTIVE',now(),now())", id, label + "-" + id + "@example.test", type);
        return id;
    }

    private RequestPostProcessor admin(UUID accountId) {
        AuthenticatedAccount principal = new AuthenticatedAccount(accountId, AccountRole.ADMIN, UUID.randomUUID());
        return authentication(new UsernamePasswordAuthenticationToken(principal, null,
                List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))));
    }

    private RequestPostProcessor receptionist(UUID accountId) {
        AuthenticatedAccount principal = new AuthenticatedAccount(accountId, AccountRole.RECEPTIONIST, UUID.randomUUID());
        return authentication(new UsernamePasswordAuthenticationToken(principal, null,
                List.of(new SimpleGrantedAuthority("ROLE_RECEPTIONIST"))));
    }

    private String templateUpdate(String start, String end, int slot, int buffer, boolean active, long version) {
        return templateUpdate(start, end, slot, buffer, active, version, 0);
    }

    private String templateUpdate(String start, String end, int slot, int buffer, boolean active, long version,
            int endDayOffset) {
        return """
                {"displayName":"Ca sáng","startsAtLocal":"%s","endsAtLocal":"%s","endDayOffset":%d,"slotDurationMinutes":%d,"endBufferMinutes":%d,"active":%s,"version":%d}
                """.formatted(start, end, endDayOffset, slot, buffer, active, version);
    }
}
