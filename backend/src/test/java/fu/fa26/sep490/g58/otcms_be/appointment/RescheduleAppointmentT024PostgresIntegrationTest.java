package fu.fa26.sep490.g58.otcms_be.appointment;

import fu.fa26.sep490.g58.otcms_be.auth.model.entity.enums.AccountType;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.support.LocalPostgresTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@LocalPostgresTest
@Import(RescheduleAppointmentT024PostgresIntegrationTest.FixedClockConfiguration.class)
class RescheduleAppointmentT024PostgresIntegrationTest {
    private static final Instant NOW = Instant.parse("2026-10-14T05:00:00Z");
    private static final Instant OLD_START = Instant.parse("2026-10-16T02:00:00Z");
    private static final Instant TARGET_START = Instant.parse("2026-10-16T03:00:00Z");
    private static final String CORRELATION = "84eea8d8-4e04-4f25-8cb1-53d3fa71ac0c";

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    private UUID patientAccount;
    private UUID receptionistAccount;
    private UUID otherPatientAccount;
    private UUID doctorAccount;
    private UUID replacementAccount;
    private UUID replacementProfile;
    private UUID patientProfile;
    private UUID otherPatientProfile;
    private UUID doctorProfile;
    private UUID receptionistProfile;
    private UUID receptionistRoom;
    private UUID service;
    private UUID appointment;
    private UUID collisionAppointment;

    @BeforeEach
    void setUp() {
        patientAccount = account("PATIENT", "patient");
        receptionistAccount = account("RECEPTIONIST", "receptionist");
        otherPatientAccount = account("PATIENT", "other");
        doctorAccount = account("DOCTOR", "doctor");
        patientProfile = patient(patientAccount, "T024 Patient");
        otherPatientProfile = patient(otherPatientAccount, "T024 Other");
        doctorProfile = UUID.randomUUID();
        service = UUID.randomUUID();
        jdbc.update("insert into clinic_services (id, name, duration_minutes, buffer_minutes, online_bookable, active) "
                + "values (?, 'T024 Reschedule', 30, 0, true, true)", service);
        jdbc.update("insert into staff_profiles (is_doctor, id, account_id, display_name, photo_url, work_contact, specialties, "
                        + "qualifications, biography, consultation_information, publicly_visible, accepting_new_bookings, in_active_directory) "
                        + "values (true, ?, ?, 'T024 Doctor', '', 'private', '', '', '', '', true, true, true)", doctorProfile, doctorAccount);
        jdbc.update("insert into doctor_services (doctor_profile_id, service_id, active) values (?, ?, true)",
                doctorProfile, service);
        jdbc.update("insert into work_shifts (id, staff_profile_id, starts_at, ends_at, booking_published_at) "
                        + "values (?, ?, ?, ?, ?)",
                UUID.randomUUID(), doctorProfile, Timestamp.from(Instant.parse("2026-10-16T02:00:00Z")),
                Timestamp.from(Instant.parse("2026-10-16T05:00:00Z")), Timestamp.from(Instant.parse("2026-10-16T02:00:00Z")));
        receptionistProfile = UUID.randomUUID();
        receptionistRoom = UUID.randomUUID();
        jdbc.update("insert into staff_profiles (id, account_id, display_name, work_contact) values (?, ?, 'T024 Receptionist', '')",
                receptionistProfile, receptionistAccount);
        jdbc.update("insert into rooms (id, room_code, display_label, room_type) values (?, ?, 'T024 Reception', 'RECEPTION')",
                receptionistRoom, "T024-" + receptionistRoom.toString().substring(0, 8));
        jdbc.update("insert into work_shifts (id, staff_profile_id, room_id, starts_at, ends_at) values (?, ?, ?, ?, ?)",
                UUID.randomUUID(), receptionistProfile, receptionistRoom,
                Timestamp.from(NOW.minusSeconds(3600)), Timestamp.from(NOW.plusSeconds(14400)));
        appointment = insertAppointment(patientProfile, patientAccount, OLD_START, "T024 private purpose");
    }

    @AfterEach
    void cleanUp() {
        if (patientAccount == null && receptionistAccount == null && otherPatientAccount == null && doctorAccount == null) return;
        String triggerMode = jdbc.queryForObject("select tgenabled::text from pg_trigger "
                        + "where tgrelid = 'audit_logs'::regclass and tgname = 'tr_audit_logs_immutable'",
                String.class);
        jdbc.execute("alter table audit_logs disable trigger tr_audit_logs_immutable");
        try {
            if (service != null) {
                jdbc.update("delete from audit_logs where source = 'appointment_audits' and entity_id in "
                        + "(select id from appointments where service_id = ?)", service);
                jdbc.update("delete from invoices where appointment_id in (select id from appointments where service_id = ?)", service);
                jdbc.update("delete from appointments where service_id = ?", service);
                jdbc.update("delete from doctor_services where service_id = ?", service);
                jdbc.update("delete from clinic_services where id = ?", service);
            }
            if (doctorProfile != null) {
                jdbc.update("delete from work_shifts where staff_profile_id = ?", doctorProfile);
                jdbc.update("delete from staff_profiles where id = ?", doctorProfile);
            }
            if (replacementProfile != null) {
                jdbc.update("delete from work_shifts where staff_profile_id = ?", replacementProfile);
                jdbc.update("delete from staff_profiles where id = ?", replacementProfile);
            }
            if (receptionistProfile != null) {
                jdbc.update("delete from work_shifts where staff_profile_id = ?", receptionistProfile);
                jdbc.update("delete from staff_profiles where id = ?", receptionistProfile);
            }
            if (receptionistRoom != null) {
                jdbc.update("delete from rooms where id = ?", receptionistRoom);
            }
            if (patientProfile != null) jdbc.update("delete from patient_profiles where id = ?", patientProfile);
            if (otherPatientProfile != null) jdbc.update("delete from patient_profiles where id = ?", otherPatientProfile);
            for (UUID id : new UUID[]{patientAccount, receptionistAccount, otherPatientAccount, doctorAccount, replacementAccount}) {
                if (id != null) jdbc.update("delete from accounts where id = ?", id);
            }
        } finally {
            switch (triggerMode) {
                case "D" -> jdbc.execute("alter table audit_logs disable trigger tr_audit_logs_immutable");
                case "R" -> jdbc.execute("alter table audit_logs enable replica trigger tr_audit_logs_immutable");
                case "A" -> jdbc.execute("alter table audit_logs enable always trigger tr_audit_logs_immutable");
                default -> jdbc.execute("alter table audit_logs enable trigger tr_audit_logs_immutable");
            }
        }
    }

    @Test
    void rescheduleCanChangeDoctorAndAuditsBothDoctors() throws Exception {
        replacementAccount = account("DOCTOR", "replacement");
        replacementProfile = UUID.randomUUID();
        jdbc.update("insert into staff_profiles (is_doctor, id, account_id, display_name, photo_url, work_contact, specialties, "
                        + "qualifications, biography, consultation_information, publicly_visible, accepting_new_bookings, in_active_directory) "
                        + "values (true, ?, ?, 'Replacement', '', 'private', '', '', '', '', true, true, true)", replacementProfile, replacementAccount);
        jdbc.update("insert into doctor_services (doctor_profile_id, service_id, active) values (?, ?, true)", replacementProfile, service);
        jdbc.update("insert into work_shifts (id, staff_profile_id, starts_at, ends_at, booking_published_at) "
                        + "values (?, ?, ?, ?, ?)", UUID.randomUUID(), replacementProfile,
                Timestamp.from(Instant.parse("2026-10-16T02:00:00Z")), Timestamp.from(Instant.parse("2026-10-16T05:00:00Z")),
                Timestamp.from(Instant.parse("2026-10-16T02:00:00Z")));
        mvc.perform(patch("/api/v1/appointments/{id}/reschedule", appointment)
                        .with(actor(receptionistAccount, AccountType.RECEPTIONIST)).with(csrf()).contentType("application/json")
                        .content("{\"startTime\":\"" + TARGET_START + "\",\"doctorId\":\"" + replacementProfile + "\",\"reason\":\"Doctor unavailable\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.doctorId").value(replacementProfile.toString()));
        assertEquals(replacementProfile, jdbc.queryForObject("select doctor_profile_id from appointments where id = ?", UUID.class, appointment));
        assertEquals(1, jdbc.queryForObject("select count(*) from audit_logs where entity_id = ? and action = 'RESCHEDULED' "
                + "and before_state->>'doctorProfileId' = ? and after_state->>'doctorProfileId' = ?", Integer.class,
                appointment, doctorProfile.toString(), replacementProfile.toString()));
    }

    @Test
    void patientCannotRescheduleBookingAndNothingIsWritten() throws Exception {
        mvc.perform(patch("/api/v1/appointments/{id}/reschedule", appointment)
                        .with(actor(patientAccount, AccountType.PATIENT)).with(csrf())
                        .header("X-Correlation-ID", CORRELATION).contentType("application/json")
                        .content("{\"startTime\":\"" + TARGET_START + "\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("MSG-50"));
        assertEquals(OLD_START, jdbc.queryForObject("select start_time from appointments where id = ?", Timestamp.class,
                appointment).toInstant());
        assertEquals(0, jdbc.queryForObject("select count(*) from audit_logs where source = 'appointment_audits' and entity_id = ? "
                + "and action = 'RESCHEDULED'", Integer.class, appointment));
    }

    @Test
    void patientSelfRescheduleIsForbiddenAndStaffRescheduleDoesNotCountAgainstPatient() throws Exception {
        insertPaidInvoice(appointment, patientProfile, patientAccount);
        Instant thirdSlot = Instant.parse("2026-10-16T04:00:00Z");

        // Staff reschedule does NOT count toward patient's 2-time limit
        mvc.perform(patch("/api/v1/appointments/{id}/reschedule", appointment)
                        .with(actor(receptionistAccount, AccountType.RECEPTIONIST)).with(csrf())
                        .contentType("application/json")
                        .content("{\"startTime\":\"" + TARGET_START + "\",\"reason\":\"Staff moved once\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.patientRescheduleCount").value(0))
                .andExpect(jsonPath("$.remainingReschedules").value(2));

        // Patients may not reschedule their own booking, paid or not: 403 MSG-50 and nothing moves
        mvc.perform(patch("/api/v1/appointments/{id}/reschedule", appointment)
                        .with(actor(patientAccount, AccountType.PATIENT)).with(csrf())
                        .contentType("application/json")
                        .content("{\"startTime\":\"" + OLD_START + "\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("MSG-50"));
        assertEquals(TARGET_START, jdbc.queryForObject("select start_time from appointments where id = ?", Timestamp.class,
                appointment).toInstant());

        // Receptionist is not limited, and staff reschedules keep the patient counter at zero
        mvc.perform(patch("/api/v1/appointments/{id}/reschedule", appointment)
                        .with(actor(receptionistAccount, AccountType.RECEPTIONIST)).with(csrf())
                        .contentType("application/json")
                        .content("{\"startTime\":\"" + thirdSlot + "\",\"reason\":\"Staff override\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.patientRescheduleCount").value(0))
                .andExpect(jsonPath("$.remainingReschedules").value(2));
    }

    @Test
    void receptionistRescheduleUpdatesSameBookingAndWritesCorrelatedAudit() throws Exception {
        mvc.perform(patch("/api/v1/appointments/{id}/reschedule", appointment)
                        .with(actor(receptionistAccount, AccountType.RECEPTIONIST)).with(csrf())
                        .header("X-Correlation-ID", CORRELATION).contentType("application/json")
                        .content("{\"startTime\":\"" + TARGET_START + "\",\"reason\":\"Clinic requested a change\"}"))
                .andExpect(status().isOk())
                .andExpect(header().string("X-Correlation-ID", CORRELATION))
                .andExpect(jsonPath("$.id").value(appointment.toString()))
                .andExpect(jsonPath("$.patientProfileId").value(patientProfile.toString()))
                .andExpect(jsonPath("$.purpose").value("T024 private purpose"))
                .andExpect(jsonPath("$.startTime").value(TARGET_START.toString()))
                .andExpect(jsonPath("$.endTime").value(TARGET_START.plusSeconds(1800).toString()))
                .andExpect(jsonPath("$.durationMinutes").value(30))
                .andExpect(jsonPath("$.bufferMinutes").value(0));
        assertEquals(1, jdbc.queryForObject("select count(*) from appointments where id = ?", Integer.class, appointment));
        assertEquals(1, jdbc.queryForObject("select count(*) from audit_logs where source = 'appointment_audits' and entity_id = ? "
                + "and action = 'RESCHEDULED' and actor_account_id = ? and actor_type = 'RECEPTIONIST' "
                + "and (before_state->>'startTime')::timestamptz = ? and (after_state->>'startTime')::timestamptz = ? and correlation_id = ? "
                + "and metadata->>'reason' = 'Clinic requested a change'", Integer.class,
                appointment, receptionistAccount, Timestamp.from(OLD_START), Timestamp.from(TARGET_START), CORRELATION));
    }

    @Test
    void patientCannotRescheduleAnotherProfileAndReceptionistNeedsReason() throws Exception {
        mvc.perform(patch("/api/v1/appointments/{id}/reschedule", appointment)
                        .with(actor(otherPatientAccount, AccountType.PATIENT)).with(csrf()).contentType("application/json")
                        .content("{\"startTime\":\"" + TARGET_START + "\"}"))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.error.code").value("MSG-50"));
        mvc.perform(patch("/api/v1/appointments/{id}/reschedule", appointment)
                        .with(actor(receptionistAccount, AccountType.RECEPTIONIST)).with(csrf()).contentType("application/json")
                        .content("{\"startTime\":\"" + TARGET_START + "\",\"reason\":\" \"}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-31"));
        assertEquals(OLD_START, jdbc.queryForObject("select start_time from appointments where id = ?", Timestamp.class,
                appointment).toInstant());
        assertEquals(0, jdbc.queryForObject("select count(*) from audit_logs where source = 'appointment_audits' and entity_id = ? "
                + "and action = 'RESCHEDULED'", Integer.class, appointment));
    }

    @Test
    void occupiedTargetLeavesOldSlotAndAuditUnchanged() throws Exception {
        collisionAppointment = insertAppointment(otherPatientProfile, otherPatientAccount, TARGET_START,
                "T024 collision appointment");
        mvc.perform(patch("/api/v1/appointments/{id}/reschedule", appointment)
                        .with(actor(receptionistAccount, AccountType.RECEPTIONIST)).with(csrf()).contentType("application/json")
                        .content("{\"startTime\":\"" + TARGET_START + "\",\"reason\":\"Patient requested a change\"}"))
                .andExpect(status().isUnprocessableEntity()).andExpect(jsonPath("$.error.code").value("MSG-24"));
        assertEquals(OLD_START, jdbc.queryForObject("select start_time from appointments where id = ?", Timestamp.class,
                appointment).toInstant());
        assertEquals(1, jdbc.queryForObject("select count(*) from audit_logs where source = 'appointment_audits' and entity_id = ? "
                + "and action = 'CREATED'", Integer.class, appointment));
        assertEquals(0, jdbc.queryForObject("select count(*) from audit_logs where source = 'appointment_audits' and entity_id = ? "
                + "and action = 'RESCHEDULED'", Integer.class, appointment));
    }

    @Test
    void receptionistReschedulingPaidNoShowSucceedsWithinSevenDaysAndRejectsBeyondSevenDays() throws Exception {
        jdbc.update("update appointments set status = 'NO_SHOW' where id = ?", appointment);
        insertPaidInvoice(appointment, patientProfile, patientAccount);

        Instant withinSevenDays = Instant.parse("2026-10-20T02:00:00Z");
        Instant beyondSevenDays = Instant.parse("2026-10-22T02:00:00Z");
        jdbc.update("insert into work_shifts (id, staff_profile_id, starts_at, ends_at, booking_published_at) "
                        + "values (?, ?, ?, ?, ?)", UUID.randomUUID(), doctorProfile,
                Timestamp.from(withinSevenDays), Timestamp.from(Instant.parse("2026-10-20T05:00:00Z")),
                Timestamp.from(withinSevenDays));
        jdbc.update("insert into work_shifts (id, staff_profile_id, starts_at, ends_at, booking_published_at) "
                        + "values (?, ?, ?, ?, ?)", UUID.randomUUID(), doctorProfile,
                Timestamp.from(beyondSevenDays), Timestamp.from(Instant.parse("2026-10-22T05:00:00Z")),
                Timestamp.from(beyondSevenDays));

        // Beyond 7-day window from NOW (2026-10-14) is rejected with BOOKING_WINDOW_VIOLATION (422 MSG-31)
        mvc.perform(patch("/api/v1/appointments/{id}/reschedule", appointment)
                        .with(actor(receptionistAccount, AccountType.RECEPTIONIST)).with(csrf())
                        .contentType("application/json")
                        .content("{\"startTime\":\"" + beyondSevenDays + "\",\"reason\":\"Too far in future\"}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("MSG-31"));
        assertEquals("NO_SHOW", jdbc.queryForObject("select status from appointments where id = ?", String.class, appointment));
        assertEquals(0, jdbc.queryForObject("select count(*) from audit_logs where source = 'appointment_audits' and entity_id = ? "
                + "and action = 'RESCHEDULED'", Integer.class, appointment));

        // Within 7-day window succeeds, restores CONFIRMED, preserves paid invoice, and audits NO_SHOW -> CONFIRMED
        mvc.perform(patch("/api/v1/appointments/{id}/reschedule", appointment)
                        .with(actor(receptionistAccount, AccountType.RECEPTIONIST)).with(csrf())
                        .contentType("application/json")
                        .content("{\"startTime\":\"" + withinSevenDays + "\",\"reason\":\"No-show rebooked within 7 days\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CONFIRMED"))
                .andExpect(jsonPath("$.startTime").value(withinSevenDays.toString()));

        assertEquals("CONFIRMED", jdbc.queryForObject("select status from appointments where id = ?", String.class, appointment));
        assertEquals(withinSevenDays, jdbc.queryForObject("select start_time from appointments where id = ?",
                Timestamp.class, appointment).toInstant());
        assertEquals(1, jdbc.queryForObject("select count(*) from invoices where appointment_id = ? and status = 'PAID'",
                Integer.class, appointment));
        assertEquals(1, jdbc.queryForObject("select count(*) from audit_logs where source = 'appointment_audits' and entity_id = ? "
                        + "and action = 'RESCHEDULED' and actor_account_id = ? and before_state->>'status' = 'NO_SHOW' "
                        + "and after_state->>'status' = 'CONFIRMED' and metadata->>'reason' = 'No-show rebooked within 7 days'",
                Integer.class, appointment, receptionistAccount));
    }

    @Test
    void rescheduleToPastIsRejectedAndReschedulingFreesOldSlotInAvailability() throws Exception {
        Instant pastTime = NOW.minusSeconds(3600);
        mvc.perform(patch("/api/v1/appointments/{id}/reschedule", appointment)
                        .with(actor(receptionistAccount, AccountType.RECEPTIONIST)).with(csrf())
                        .contentType("application/json")
                        .content("{\"startTime\":\"" + pastTime + "\",\"reason\":\"Past slot\"}"))
                .andExpect(status().isUnprocessableEntity());
        assertEquals(OLD_START, jdbc.queryForObject("select start_time from appointments where id = ?", Timestamp.class,
                appointment).toInstant());
        assertEquals(0, jdbc.queryForObject("select count(*) from audit_logs where source = 'appointment_audits' and entity_id = ? "
                + "and action = 'RESCHEDULED'", Integer.class, appointment));

        // Before rescheduling: OLD_START is occupied and TARGET_START is available
        mvc.perform(get("/api/v1/appointments/availability")
                        .param("serviceId", service.toString())
                        .param("from", "2026-10-16")
                        .param("to", "2026-10-16")
                        .param("doctorId", doctorProfile.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.slots[?(@.startTime=='" + OLD_START + "')]").isEmpty())
                .andExpect(jsonPath("$.slots[?(@.startTime=='" + TARGET_START + "')]").isNotEmpty());

        mvc.perform(patch("/api/v1/appointments/{id}/reschedule", appointment)
                        .with(actor(receptionistAccount, AccountType.RECEPTIONIST)).with(csrf())
                        .contentType("application/json")
                        .content("{\"startTime\":\"" + TARGET_START + "\",\"reason\":\"Move to free old slot\"}"))
                .andExpect(status().isOk());

        // After rescheduling: OLD_START is available again and TARGET_START is occupied
        mvc.perform(get("/api/v1/appointments/availability")
                        .param("serviceId", service.toString())
                        .param("from", "2026-10-16")
                        .param("to", "2026-10-16")
                        .param("doctorId", doctorProfile.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.slots[?(@.startTime=='" + OLD_START + "')]").isNotEmpty())
                .andExpect(jsonPath("$.slots[?(@.startTime=='" + TARGET_START + "')]").isEmpty());
    }

    private void insertPaidInvoice(UUID appointmentId, UUID profileId, UUID creatorId) {
        UUID invoiceId = UUID.randomUUID();
        jdbc.update("insert into invoices (id, invoice_number, patient_profile_id, appointment_id, source_type, "
                        + "source_fingerprint, status, created_by_account_id) values (?, ?, ?, ?, 'APPOINTMENT', ?, 'PAID', ?)",
                invoiceId, "INV-T024-" + invoiceId.toString().substring(0, 8), profileId, appointmentId,
                invoiceId.toString().replace("-", "").repeat(2), creatorId);
    }

    private UUID insertAppointment(UUID profileId, UUID creator, Instant start, String purpose) {
        UUID id = UUID.randomUUID();
        Instant end = start.plusSeconds(1800);
        jdbc.update("insert into appointments (id, patient_profile_id, service_id, doctor_profile_id, status, "
                        + "booking_source, purpose, start_time, end_time, duration_minutes, buffer_minutes, created_by_account_id) "
                        + "values (?, ?, ?, ?, 'CONFIRMED', 'PATIENT_ONLINE', ?, ?, ?, 30, 0, ?)",
                id, profileId, service, doctorProfile, purpose, Timestamp.from(start), Timestamp.from(end), creator);
        jdbc.update("insert into audit_logs (entity_id, actor_account_id, actor_type, source, category, action, record_type, after_state, occurred_at, correlation_id) "
                        + "values (?, ?, 'PATIENT', 'appointment_audits', 'APPOINTMENT', 'CREATED', 'APPOINTMENT', "
                        + "jsonb_build_object('status', 'CONFIRMED', 'doctorProfileId', cast(? as uuid), 'startTime', cast(? as timestamptz), 'endTime', cast(? as timestamptz)), ?, ?)",
                id, creator, doctorProfile, Timestamp.from(start), Timestamp.from(end), Timestamp.from(NOW), UUID.randomUUID().toString());
        return id;
    }

    private UUID account(String type, String suffix) {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into accounts (id, normalized_email, account_type, status, created_at, updated_at) "
                        + "values (?, ?, ?, 'ACTIVE', ?, ?)", id, "t024-" + suffix + "-" + id + "@example.test", type,
                Timestamp.from(NOW), Timestamp.from(NOW));
        return id;
    }

    private UUID patient(UUID accountId, String name) {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into patient_profiles (id, account_id, full_name, phone_canonical, phone_owner_type, "
                        + "date_of_birth, gender) values (?, ?, ?, ?, 'PATIENT', '1990-01-01', 'OTHER')",
                id, accountId, name, "+849" + UUID.randomUUID().toString().replace("-", "").substring(0, 9));
        return id;
    }

    private RequestPostProcessor actor(UUID id, AccountType type) {
        var principal = new AuthenticatedAccount(id, fu.fa26.sep490.g58.otcms_be.common.security.AccountRole.valueOf(type.name()), UUID.randomUUID());
        return authentication(new UsernamePasswordAuthenticationToken(principal, null,
                List.of(new SimpleGrantedAuthority("ROLE_" + type.name()))));
    }

    @TestConfiguration(proxyBeanMethods = false)
    static class FixedClockConfiguration {
        @Primary @Bean Clock t024Clock() { return Clock.fixed(NOW, ZoneId.of("UTC")); }
    }
}
