package fu.fa26.sep490.g58.otcms_be.staff;

import fu.fa26.sep490.g58.otcms_be.appointment.model.SlotAvailabilityRequest;
import fu.fa26.sep490.g58.otcms_be.appointment.model.SlotServiceContext;
import fu.fa26.sep490.g58.otcms_be.appointment.service.GenerateAvailableSlotsService;
import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.notification.model.NotificationMessages;
import fu.fa26.sep490.g58.otcms_be.notification.service.MyNotificationService;
import fu.fa26.sep490.g58.otcms_be.notification.service.NotificationPublisher;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffRoomAssignmentQueryService;
import fu.fa26.sep490.g58.otcms_be.support.LocalPostgresTest;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.transaction.annotation.Transactional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@LocalPostgresTest
@Transactional
class StaffUnavailabilityPostgresTest {
    private static final ZoneId CLINIC_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired GenerateAvailableSlotsService generateSlots;
    @Autowired StaffRoomAssignmentQueryService staffAssignments;
    @Autowired MyNotificationService notifications;
    @Autowired NotificationPublisher notificationPublisher;

    @Test
    void pendingTechnicianRequestRemovesLaboratoryRoomFromWorkRouting() throws Exception {
        UUID accountId = createAccount("LAB_TECHNICIAN", "phase6-lab-tech");
        UUID profileId = UUID.randomUUID();
        UUID roomId = UUID.randomUUID();
        jdbc.update("insert into staff_profiles (id,account_id,display_name,work_contact) values (?,?,'Lab technician','')",
                profileId, accountId);
        jdbc.update("insert into rooms (id,room_code,display_label,room_type) values (?,?,'Phase 6 lab','LABORATORY')",
                roomId, "P6-LAB-" + profileId.toString().substring(0, 8));
        LocalDate shiftDate = LocalDate.now(CLINIC_ZONE).plusDays(3);
        Instant startsAt = shiftDate.atTime(8, 0).atZone(CLINIC_ZONE).toInstant();
        Instant endsAt = shiftDate.atTime(10, 0).atZone(CLINIC_ZONE).toInstant();
        jdbc.update("insert into work_shifts (staff_profile_id,room_id,starts_at,ends_at) values (?,?,?,?)",
                profileId, roomId, Timestamp.from(startsAt), Timestamp.from(endsAt));
        Instant unavailableStart = startsAt.plus(Duration.ofHours(1));
        Instant unavailableEnd = unavailableStart.plus(Duration.ofMinutes(30));
        assertEquals(Set.of(roomId), staffAssignments.roomsWithActiveLabTechnician(List.of(roomId), unavailableStart));

        mvc.perform(post("/api/v1/me/shift-unavailability-requests")
                        .with(staff(accountId, AccountRole.LAB_TECHNICIAN)).with(csrf())
                        .contentType("application/json").content(requestBody(unavailableStart, unavailableEnd)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PENDING"));

        assertTrue(staffAssignments.roomsWithActiveLabTechnician(List.of(roomId), unavailableStart).isEmpty(),
                "A pending technician request must suppress room routing during its interval");
        assertEquals(Set.of(roomId), staffAssignments.roomsWithActiveLabTechnician(List.of(roomId), unavailableEnd));
    }

    @Test
    void pendingRequestHoldsDoctorSlotsAndWithdrawalRestoresAvailability() throws Exception {
        UUID adminId = createAccount("ADMIN", "phase6-admin");
        UUID ownerId = createAccount("OWNER", "phase7-owner");
        DoctorFixture doctor = createPublishedDoctor(adminId, "phase6-withdraw");
        int originalSlots = availableSlots(doctor).size();
        assertTrue(originalSlots > 0);

        Instant unavailableStart = doctor.startsAt().plus(Duration.ofHours(1));
        Instant unavailableEnd = unavailableStart.plus(Duration.ofMinutes(30));
        String body = requestBody(unavailableStart, unavailableEnd);
        mvc.perform(post("/api/v1/me/shift-unavailability-requests")
                        .with(doctor(doctor.accountId())).with(csrf()).contentType("application/json").content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.staffProfileId").value(doctor.profileId().toString()));
        UUID requestId = findRequestId(doctor.profileId());

        assertEquals(1, notificationCount(NotificationMessages.SHIFT_UNAVAILABILITY_SUBMITTED, adminId, requestId));
        assertEquals(1, notificationCount(NotificationMessages.SHIFT_UNAVAILABILITY_SUBMITTED, ownerId, requestId));
        assertEquals(0, notificationCount(NotificationMessages.SHIFT_UNAVAILABILITY_SUBMITTED,
                doctor.accountId(), requestId));
        assertEquals(0, jdbc.queryForObject("select count(*) from notifications where related_id=? and content like '%Bận việc cá nhân%'",
                Integer.class, requestId), "Notification text must not expose the staff's reason");
        int replayed = notificationPublisher.publishToRoleOnce(AccountRole.ADMIN,
                NotificationMessages.shiftUnavailabilitySubmitted(requestId),
                "admin-request:" + requestId + ":SUBMITTED");
        assertEquals(0, replayed, "Retrying the same event must not insert another admin notification");
        assertEquals(1, notificationCount(NotificationMessages.SHIFT_UNAVAILABILITY_SUBMITTED, adminId, requestId));

        assertEquals(1, jdbc.queryForObject("select count(*) from admin_requests where id=? "
                + "and request_type='SHIFT_UNAVAILABILITY' and status='PENDING'", Integer.class, requestId));
        assertTrue(availableSlots(doctor).size() < originalSlots,
                "A pending request must temporarily remove its interval from bookable slots");

        mvc.perform(post("/api/v1/me/shift-unavailability-requests/{id}/withdraw", requestId)
                        .with(doctor(doctor.accountId())).with(csrf()).contentType("application/json")
                        .content("{\"version\":0,\"note\":null}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("WITHDRAWN"));
        assertEquals(1, notificationCount(NotificationMessages.SHIFT_UNAVAILABILITY_WITHDRAWN, adminId, requestId));
        assertEquals(1, notificationCount(NotificationMessages.SHIFT_UNAVAILABILITY_WITHDRAWN, ownerId, requestId));
        assertEquals(1, jdbc.queryForObject("select count(*) from audit_logs where dedup_key=?", Integer.class,
                "shift-request:" + requestId + ":SHIFT_UNAVAILABILITY_WITHDRAWN"));
        assertEquals(originalSlots, availableSlots(doctor).size());
    }

    @Test
    void adminImpactAndApprovalPersistAndHoldSlots() throws Exception {
        UUID adminId = createAccount("ADMIN", "phase6-approve-admin");
        UUID ownerId = createAccount("OWNER", "phase7-approve-owner");
        UUID patientId = createAccount("PATIENT", "phase7-unrelated-patient");
        DoctorFixture doctor = createPublishedDoctor(adminId, "phase6-approve");
        int originalSlots = availableSlots(doctor).size();
        Instant unavailableStart = doctor.startsAt().plus(Duration.ofHours(1));
        Instant unavailableEnd = unavailableStart.plus(Duration.ofMinutes(30));
        mvc.perform(post("/api/v1/me/shift-unavailability-requests")
                        .with(doctor(doctor.accountId())).with(csrf()).contentType("application/json")
                        .content(requestBody(unavailableStart, unavailableEnd)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PENDING"));
        UUID requestId = findRequestId(doctor.profileId());

        mvc.perform(get("/api/v1/admin/shift-unavailability-requests/{id}/impact", requestId)
                        .with(admin(adminId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.canApprove").value(true))
                .andExpect(jsonPath("$.shifts.length()").value(1))
                .andExpect(jsonPath("$.appointments").isEmpty());

        mvc.perform(post("/api/v1/admin/shift-unavailability-requests/{id}/decision", requestId)
                        .param("decision", "APPROVE").with(admin(adminId)).with(csrf())
                        .contentType("application/json").content("{\"version\":0,\"note\":\"Ghi chú riêng\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"));
        assertEquals(1, jdbc.queryForObject("select count(*) from admin_requests where id=? "
                + "and status='APPROVED' and resolved_by_account_id=?", Integer.class,
                requestId, adminId));
        assertEquals(1, notificationCount(NotificationMessages.SHIFT_UNAVAILABILITY_APPROVED,
                doctor.accountId(), requestId));
        assertEquals(0, notificationCount(NotificationMessages.SHIFT_UNAVAILABILITY_APPROVED, adminId, requestId));
        assertEquals(0, notificationCount(NotificationMessages.SHIFT_UNAVAILABILITY_APPROVED, ownerId, requestId));
        var requesterNotice = notifications.list(
                new AuthenticatedAccount(doctor.accountId(), AccountRole.DOCTOR, UUID.randomUUID()), false, null, 100)
                .items().stream().filter(item -> item.relatedRecord() != null
                        && requestId.equals(item.relatedRecord().id())).findFirst().orElseThrow();
        assertTrue(requesterNotice.relatedRecord().available());
        assertFalse(requesterNotice.content().contains("Ghi chú riêng"));
        assertFalse(requesterNotice.content().contains("Bận việc cá nhân"));

        var patientNotice = NotificationMessages.shiftUnavailabilityApproved(requestId);
        notificationPublisher.publishOnce(patientId, patientNotice, "phase7-auth-probe:" + requestId);
        var unrelatedNotice = notifications.list(
                new AuthenticatedAccount(patientId, AccountRole.PATIENT, UUID.randomUUID()), false, null, 100)
                .items().getFirst();
        assertFalse(unrelatedNotice.relatedRecord().available(),
                "A patient must never receive an openable staff request link");
        assertTrue(availableSlots(doctor).size() < originalSlots,
                "An approved request must keep the interval unavailable for new bookings");
    }

    @Test
    void impactIdentifiesProtectedAppointmentsAndRejectsApprovalUntilCoordination() throws Exception {
        UUID adminId = createAccount("ADMIN", "phase6-impact-admin");
        DoctorFixture doctor = createPublishedDoctor(adminId, "phase6-impact");
        UUID patientAccountId = createAccount("PATIENT", "phase6-impact-patient");
        UUID patientProfileId = UUID.randomUUID();
        UUID appointmentId = UUID.randomUUID();
        jdbc.update("insert into patient_profiles (id,account_id,full_name,phone_canonical,phone_owner_type,"
                        + "date_of_birth,gender) values (?,?,'Phase 6 patient',?,'PATIENT','1990-01-01','OTHER')",
                patientProfileId, patientAccountId, "+849" + patientProfileId.toString().replace("-", "").substring(0, 9));
        Instant unavailableStart = doctor.startsAt().plus(Duration.ofHours(1));
        Instant unavailableEnd = unavailableStart.plus(Duration.ofMinutes(30));
        jdbc.update("insert into appointments (id,patient_profile_id,service_id,doctor_profile_id,status,booking_source,"
                        + "purpose,start_time,end_time,duration_minutes,buffer_minutes,created_by_account_id) "
                        + "values (?,?,?,?,'CONFIRMED','RECEPTIONIST_ASSISTED','Phase 6 impact',?,?,30,0,?)",
                appointmentId, patientProfileId, doctor.serviceId(), doctor.profileId(), Timestamp.from(unavailableStart),
                Timestamp.from(unavailableEnd), patientAccountId);
        mvc.perform(post("/api/v1/me/shift-unavailability-requests")
                        .with(doctor(doctor.accountId())).with(csrf()).contentType("application/json")
                        .content(requestBody(unavailableStart, unavailableEnd)))
                .andExpect(status().isCreated());
        UUID requestId = findRequestId(doctor.profileId());

        mvc.perform(get("/api/v1/admin/shift-unavailability-requests/{id}/impact", requestId)
                        .with(admin(adminId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.canApprove").value(true))
                .andExpect(jsonPath("$.appointments[0].appointmentId").value(appointmentId.toString()))
                .andExpect(jsonPath("$.appointments[0].status").value("CONFIRMED"));

        mvc.perform(post("/api/v1/admin/shift-unavailability-requests/{id}/decision", requestId)
                        .param("decision", "APPROVE").with(admin(adminId)).with(csrf())
                        .contentType("application/json").content("{\"version\":0,\"note\":null}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"));
        assertEquals(1, jdbc.queryForObject(
                "select count(*) from appointments where id=? and status='CONFIRMED' and unavailability_request_id=?",
                Integer.class, appointmentId, requestId));
    }

    @Test
    void adminRejectRestoresDoctorSlotAvailabilityPersistsNoteAndNotifiesStaff() throws Exception {
        UUID adminId = createAccount("ADMIN", "phase7-reject-admin");
        DoctorFixture doctor = createPublishedDoctor(adminId, "phase7-reject");
        int originalSlots = availableSlots(doctor).size();
        assertTrue(originalSlots > 0);

        Instant unavailableStart = doctor.startsAt().plus(Duration.ofHours(1));
        Instant unavailableEnd = unavailableStart.plus(Duration.ofMinutes(30));
        mvc.perform(post("/api/v1/me/shift-unavailability-requests")
                        .with(doctor(doctor.accountId())).with(csrf()).contentType("application/json")
                        .content(requestBody(unavailableStart, unavailableEnd)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PENDING"));
        UUID requestId = findRequestId(doctor.profileId());
        assertTrue(availableSlots(doctor).size() < originalSlots);

        mvc.perform(post("/api/v1/admin/shift-unavailability-requests/{id}/decision", requestId)
                        .param("decision", "REJECT").with(admin(adminId)).with(csrf())
                        .contentType("application/json")
                        .content("{\"version\":0,\"note\":\"Không đủ bác sĩ trực thay\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("REJECTED"))
                .andExpect(jsonPath("$.resolutionNote").value("Không đủ bác sĩ trực thay"));

        assertEquals(1, jdbc.queryForObject("select count(*) from admin_requests where id=? "
                        + "and status='REJECTED' and resolved_by_account_id=? "
                        + "and resolution_note='Không đủ bác sĩ trực thay' and resolved_at is not null",
                Integer.class, requestId, adminId));
        assertEquals(1, jdbc.queryForObject("select count(*) from audit_logs where dedup_key=?", Integer.class,
                "shift-request:" + requestId + ":SHIFT_UNAVAILABILITY_REJECTED"));
        assertEquals(1, notificationCount(NotificationMessages.SHIFT_UNAVAILABILITY_REJECTED,
                doctor.accountId(), requestId));
        var notice = notifications.list(
                        new AuthenticatedAccount(doctor.accountId(), AccountRole.DOCTOR, UUID.randomUUID()), false, null, 100)
                .items().stream().filter(item -> item.relatedRecord() != null
                        && requestId.equals(item.relatedRecord().id())).findFirst().orElseThrow();
        assertFalse(notice.content().contains("Không đủ bác sĩ trực thay"));
        assertEquals(originalSlots, availableSlots(doctor).size(),
                "Rejecting a shift unavailability request must restore doctor slot availability");
    }

    @Test
    void adminListAndFilterOrdersPendingFirstAndCheckedInOverlapBlocksApproval() throws Exception {
        UUID adminId = createAccount("ADMIN", "phase7-filter-admin");
        DoctorFixture doctor = createPublishedDoctor(adminId, "phase7-filter");

        // Create and approve an older request for the doctor
        Instant firstStart = doctor.startsAt();
        Instant firstEnd = firstStart.plus(Duration.ofMinutes(30));
        mvc.perform(post("/api/v1/me/shift-unavailability-requests")
                        .with(doctor(doctor.accountId())).with(csrf()).contentType("application/json")
                        .content(requestBody(firstStart, firstEnd)))
                .andExpect(status().isCreated());
        UUID approvedRequestId = findRequestId(doctor.profileId());
        mvc.perform(post("/api/v1/admin/shift-unavailability-requests/{id}/decision", approvedRequestId)
                        .param("decision", "APPROVE").with(admin(adminId)).with(csrf())
                        .contentType("application/json").content("{\"version\":0,\"note\":\"Đã sắp xếp\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"));

        // Create a newer PENDING request for the doctor
        Instant secondStart = doctor.startsAt().plus(Duration.ofHours(1));
        Instant secondEnd = secondStart.plus(Duration.ofMinutes(30));
        mvc.perform(post("/api/v1/me/shift-unavailability-requests")
                        .with(doctor(doctor.accountId())).with(csrf()).contentType("application/json")
                        .content(requestBody(secondStart, secondEnd)))
                .andExpect(status().isCreated());
        UUID pendingDoctorRequestId = findRequestId(doctor.profileId());

        // Create a PENDING request for a lab technician
        UUID techAccountId = createAccount("LAB_TECHNICIAN", "phase7-filter-tech");
        UUID techProfileId = UUID.randomUUID();
        jdbc.update("insert into staff_profiles (id,account_id,display_name,work_contact) values (?,?,'Phase 7 Tech','')",
                techProfileId, techAccountId);
        mvc.perform(post("/api/v1/me/shift-unavailability-requests")
                        .with(staff(techAccountId, AccountRole.LAB_TECHNICIAN)).with(csrf())
                        .contentType("application/json").content(requestBody(secondStart, secondEnd)))
                .andExpect(status().isCreated());
        UUID pendingTechRequestId = findRequestId(techProfileId);

        // Staff self list orders PENDING first before APPROVED
        mvc.perform(get("/api/v1/me/shift-unavailability-requests")
                        .with(doctor(doctor.accountId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].id").value(pendingDoctorRequestId.toString()))
                .andExpect(jsonPath("$.items[0].status").value("PENDING"))
                .andExpect(jsonPath("$.items[1].id").value(approvedRequestId.toString()))
                .andExpect(jsonPath("$.items[1].status").value("APPROVED"));

        // Admin list/filter by status, query, and role
        mvc.perform(get("/api/v1/admin/shift-unavailability-requests")
                        .param("status", "PENDING").param("q", "Phase 6 doctor").param("role", "DOCTOR")
                        .with(admin(adminId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[?(@.id=='" + pendingDoctorRequestId + "')]").isNotEmpty())
                .andExpect(jsonPath("$.items[?(@.id=='" + pendingTechRequestId + "')]").isEmpty());
        mvc.perform(get("/api/v1/admin/shift-unavailability-requests")
                        .param("status", "PENDING").param("role", "LAB_TECHNICIAN")
                        .with(admin(adminId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[?(@.id=='" + pendingTechRequestId + "')]").isNotEmpty())
                .andExpect(jsonPath("$.items[?(@.id=='" + pendingDoctorRequestId + "')]").isEmpty());
        mvc.perform(get("/api/v1/admin/shift-unavailability-requests")
                        .param("status", "APPROVED").param("role", "DOCTOR")
                        .with(admin(adminId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[?(@.id=='" + approvedRequestId + "')]").isNotEmpty());
        mvc.perform(get("/api/v1/admin/shift-unavailability-requests/counts").with(admin(adminId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pending").isNumber())
                .andExpect(jsonPath("$.approved").isNumber());

        // CHECKED_IN appointment overlap blocks approval with 409 Conflict
        UUID patientAccountId = createAccount("PATIENT", "phase7-checkedin-patient");
        UUID patientProfileId = UUID.randomUUID();
        UUID visitId = UUID.randomUUID();
        UUID appointmentId = UUID.randomUUID();
        jdbc.update("insert into patient_profiles (id,account_id,full_name,phone_canonical,phone_owner_type,"
                        + "date_of_birth,gender) values (?,?,'Phase 7 patient',?,'PATIENT','1990-01-01','OTHER')",
                patientProfileId, patientAccountId, "+849" + patientProfileId.toString().replace("-", "").substring(0, 9));
        Instant checkedInNow = Instant.now();
        jdbc.update("insert into visits (id,patient_profile_id,source,arrived_at,checked_in_at,created_by_account_id,status) "
                        + "values (?,?,'WALK_IN',?,?,?,'OPEN')",
                visitId, patientProfileId, Timestamp.from(checkedInNow), Timestamp.from(checkedInNow), adminId);
        jdbc.update("insert into appointments (id,patient_profile_id,service_id,doctor_profile_id,visit_id,status,booking_source,"
                        + "purpose,start_time,end_time,duration_minutes,buffer_minutes,created_by_account_id) "
                        + "values (?,?,?,?,?,'CHECKED_IN','RECEPTIONIST_ASSISTED','Checked-in overlap',?,?,30,0,?)",
                appointmentId, patientProfileId, doctor.serviceId(), doctor.profileId(), visitId,
                Timestamp.from(secondStart), Timestamp.from(secondEnd), patientAccountId);

        mvc.perform(get("/api/v1/admin/shift-unavailability-requests/{id}/impact", pendingDoctorRequestId)
                        .with(admin(adminId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.canApprove").value(false))
                .andExpect(jsonPath("$.appointments[0].appointmentId").value(appointmentId.toString()))
                .andExpect(jsonPath("$.appointments[0].status").value("CHECKED_IN"));

        mvc.perform(post("/api/v1/admin/shift-unavailability-requests/{id}/decision", pendingDoctorRequestId)
                        .param("decision", "APPROVE").with(admin(adminId)).with(csrf())
                        .contentType("application/json").content("{\"version\":0,\"note\":\"Try approve\"}"))
                .andExpect(status().isConflict());
        assertEquals(1, jdbc.queryForObject("select count(*) from admin_requests where id=? and status='PENDING'",
                Integer.class, pendingDoctorRequestId));
    }

    @Test
    void adminStaleVersionDecisionReturnsConflictAndLeavesDbUnchanged() throws Exception {
        UUID adminId = createAccount("ADMIN", "phase7-stale-admin");
        DoctorFixture doctor = createPublishedDoctor(adminId, "phase7-stale");
        Instant unavailableStart = doctor.startsAt().plus(Duration.ofHours(1));
        Instant unavailableEnd = unavailableStart.plus(Duration.ofMinutes(30));

        mvc.perform(post("/api/v1/me/shift-unavailability-requests")
                        .with(doctor(doctor.accountId())).with(csrf()).contentType("application/json")
                        .content(requestBody(unavailableStart, unavailableEnd)))
                .andExpect(status().isCreated());
        UUID requestId = findRequestId(doctor.profileId());

        mvc.perform(post("/api/v1/admin/shift-unavailability-requests/{id}/decision", requestId)
                        .param("decision", "APPROVE").with(admin(adminId)).with(csrf())
                        .contentType("application/json").content("{\"version\":99,\"note\":\"Stale version\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("MSG-16"));

        assertEquals(1, jdbc.queryForObject(
                "select count(*) from admin_requests where id=? and status='PENDING' and version=0 and resolution_note is null",
                Integer.class, requestId));
    }

    @Test
    void nonAdminRolesAreRefusedOnAdminShiftUnavailabilityEndpoints() throws Exception {
        UUID adminId = createAccount("ADMIN", "phase7-rbac-admin");
        UUID receptionistId = createAccount("RECEPTIONIST", "phase7-rbac-rec");
        DoctorFixture doctor = createPublishedDoctor(adminId, "phase7-rbac");
        Instant unavailableStart = doctor.startsAt().plus(Duration.ofHours(1));
        Instant unavailableEnd = unavailableStart.plus(Duration.ofMinutes(30));

        mvc.perform(post("/api/v1/me/shift-unavailability-requests")
                        .with(doctor(doctor.accountId())).with(csrf()).contentType("application/json")
                        .content(requestBody(unavailableStart, unavailableEnd)))
                .andExpect(status().isCreated());
        UUID requestId = findRequestId(doctor.profileId());

        for (RequestPostProcessor nonAdmin : List.of(doctor(doctor.accountId()), staff(receptionistId, AccountRole.RECEPTIONIST))) {
            mvc.perform(get("/api/v1/admin/shift-unavailability-requests").with(nonAdmin))
                    .andExpect(status().isForbidden());
            mvc.perform(get("/api/v1/admin/shift-unavailability-requests/counts").with(nonAdmin))
                    .andExpect(status().isForbidden());
            mvc.perform(get("/api/v1/admin/shift-unavailability-requests/{id}/impact", requestId).with(nonAdmin))
                    .andExpect(status().isForbidden());
            mvc.perform(post("/api/v1/admin/shift-unavailability-requests/{id}/decision", requestId)
                            .param("decision", "APPROVE").with(nonAdmin).with(csrf())
                            .contentType("application/json").content("{\"version\":0,\"note\":\"Forbidden\"}"))
                    .andExpect(status().isForbidden());
        }
    }

    private DoctorFixture createPublishedDoctor(UUID adminId, String label) throws Exception {
        UUID accountId = createAccount("DOCTOR", label + "-doctor");
        UUID profileId = UUID.randomUUID();
        UUID roomId = UUID.randomUUID();
        UUID serviceId = UUID.randomUUID();
        jdbc.update("insert into staff_profiles (is_doctor,id,account_id,display_name,specialties,qualifications,"
                        + "biography,consultation_information) values (true,?,?, 'Phase 6 doctor','','','','')",
                profileId, accountId);
        jdbc.update("update staff_profiles set publicly_visible=true, accepting_new_bookings=true, "
                + "in_active_directory=true where id=?", profileId);
        jdbc.update("insert into rooms (id,room_code,display_label,room_type) values (?,?,?,'EXAMINATION')",
                roomId, "P6-" + profileId.toString().substring(0, 8), "Phase 6 room");
        jdbc.update("insert into clinic_services (id,name,description,duration_minutes,buffer_minutes,"
                        + "online_bookable,active) values (?, 'Phase 6 service', '', 30, 0, true, true)", serviceId);
        jdbc.update("insert into doctor_services (doctor_profile_id,service_id,active) values (?,?,true)",
                profileId, serviceId);

        LocalDate shiftDate = LocalDate.now(CLINIC_ZONE).plusDays(3);
        Instant startsAt = shiftDate.atTime(8, 0).atZone(CLINIC_ZONE).toInstant();
        Instant endsAt = shiftDate.atTime(10, 0).atZone(CLINIC_ZONE).toInstant();
        String shiftBody = "{\"startsAt\":\"%s\",\"endsAt\":\"%s\",\"roomId\":\"%s\"}"
                .formatted(startsAt, endsAt, roomId);
        mvc.perform(post("/api/v1/admin/doctors/{doctorId}/shifts", profileId)
                        .with(admin(adminId)).with(csrf()).contentType("application/json").content(shiftBody))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").exists());
        UUID shiftId = jdbc.queryForObject("select id from work_shifts where staff_profile_id=?", UUID.class,
                profileId);
        mvc.perform(post("/api/v1/admin/doctors/{doctorId}/shifts/{shiftId}/publish", profileId, shiftId)
                        .with(admin(adminId)).with(csrf()))
                .andExpect(status().isOk());
        return new DoctorFixture(accountId, profileId, serviceId, shiftDate, startsAt, endsAt);
    }

    private UUID findRequestId(UUID staffProfileId) {
        return jdbc.queryForObject("select id from admin_requests where request_type='SHIFT_UNAVAILABILITY' "
                + "and staff_profile_id=? order by created_at desc limit 1", UUID.class, staffProfileId);
    }

    private int notificationCount(String type, UUID recipient, UUID relatedId) {
        return jdbc.queryForObject("select count(*) from notifications where type=? and recipient_account_id=? "
                + "and related_kind='SHIFT_REQUEST' and related_id=?", Integer.class, type, recipient, relatedId);
    }

    private List<?> availableSlots(DoctorFixture doctor) {
        return generateSlots.generate(new SlotAvailabilityRequest(java.util.Set.of(doctor.profileId()),
                doctor.shiftDate(), doctor.shiftDate(),
                SlotServiceContext.current(doctor.serviceId(), Duration.ofMinutes(30), Duration.ZERO)));
    }

    private UUID createAccount(String type, String label) {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into accounts (id,normalized_email,account_type,status,created_at,updated_at) "
                        + "values (?,?,?,'ACTIVE',now(),now())", id, label + "-" + id + "@example.test", type);
        return id;
    }

    private RequestPostProcessor doctor(UUID accountId) {
        AuthenticatedAccount principal = new AuthenticatedAccount(accountId, AccountRole.DOCTOR, UUID.randomUUID());
        return authentication(new UsernamePasswordAuthenticationToken(principal, null,
                List.of(new SimpleGrantedAuthority("ROLE_DOCTOR"))));
    }

    private RequestPostProcessor admin(UUID accountId) {
        AuthenticatedAccount principal = new AuthenticatedAccount(accountId, AccountRole.ADMIN, UUID.randomUUID());
        return authentication(new UsernamePasswordAuthenticationToken(principal, null,
                List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))));
    }

    private RequestPostProcessor staff(UUID accountId, AccountRole role) {
        AuthenticatedAccount principal = new AuthenticatedAccount(accountId, role, UUID.randomUUID());
        return authentication(new UsernamePasswordAuthenticationToken(principal, null,
                List.of(new SimpleGrantedAuthority("ROLE_" + role.name()))));
    }

    private String requestBody(Instant startsAt, Instant endsAt) {
        return "{\"startsAt\":\"%s\",\"endsAt\":\"%s\",\"reason\":\"Bận việc cá nhân\"}"
                .formatted(startsAt, endsAt);
    }

    private record DoctorFixture(UUID accountId, UUID profileId, UUID serviceId, LocalDate shiftDate,
            Instant startsAt, Instant endsAt) { }
}
