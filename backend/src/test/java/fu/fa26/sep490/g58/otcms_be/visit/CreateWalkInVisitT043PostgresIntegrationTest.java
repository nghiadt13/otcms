package fu.fa26.sep490.g58.otcms_be.visit;

import fu.fa26.sep490.g58.otcms_be.auth.model.entity.enums.AccountType;
import fu.fa26.sep490.g58.otcms_be.support.LocalPostgresTest;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.RequestBuilder;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@LocalPostgresTest
@Import(CreateWalkInVisitT043PostgresIntegrationTest.FixedClockConfiguration.class)
class CreateWalkInVisitT043PostgresIntegrationTest {
    private static final Instant NOW = Instant.parse("2026-10-18T15:00:00Z");
    private static final Instant WALK_IN_SLOT = NOW.plusSeconds(900);
    private static final String CORRELATION = "a4d61fa1-2d15-42d3-bf7b-e04e8901257d";

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired MutableTestClock testClock;
    @Autowired fu.fa26.sep490.g58.otcms_be.visit.service.CreateWalkInVisitService walkIns;
    @Autowired fu.fa26.sep490.g58.otcms_be.visit.service.ExitWalkInReceptionQueueService queueExit;
    private UUID secondReceptionist;

    private UUID receptionist;
    private UUID patientAccount;
    private UUID otherPatientAccount;
    private UUID patientProfile;
    private UUID otherPatientProfile;
    private UUID accountlessPatientProfile;
    private UUID serviceId;
    private UUID doctorAccount;
    private UUID doctorProfile;
    private UUID shiftId;
    private final List<UUID> visitIds = new ArrayList<>();
    private final List<UUID> appointmentIds = new ArrayList<>();

    @BeforeEach
    void setUp() {
        purgeStaleT043Fixtures();
        testClock.set(NOW);
        receptionist = account(AccountType.RECEPTIONIST, "receptionist");
        patientAccount = account(AccountType.PATIENT, "patient");
        otherPatientAccount = account(AccountType.PATIENT, "other-patient");
        doctorAccount = account(AccountType.DOCTOR, "doctor");
        patientProfile = patient(patientAccount, "T043 Patient");
        otherPatientProfile = patient(otherPatientAccount, "T043 Other Patient");
        accountlessPatientProfile = UUID.randomUUID();
        jdbc.update("insert into patient_profiles (id, account_id, full_name, phone_canonical, phone_owner_type, "
                + "date_of_birth, gender) values (?, null, 'T043 Accountless', ?, 'PATIENT', '1990-01-01', 'OTHER')",
                accountlessPatientProfile,
                "+848" + UUID.randomUUID().toString().replace("-", "").substring(0, 9));

        serviceId = UUID.randomUUID();
        jdbc.update("insert into clinic_services (id, name, duration_minutes, buffer_minutes, online_bookable, active) "
                + "values (?, 'T043 Service', 30, 5, true, true)", serviceId);
        doctorProfile = UUID.randomUUID();
        jdbc.update("insert into staff_profiles (is_doctor, id, account_id, display_name, photo_url, work_contact, specialties, "
                        + "qualifications, biography, consultation_information, publicly_visible, accepting_new_bookings, in_active_directory) "
                        + "values (true, ?, ?, 'T043 Doctor', '', 'private', '', '', '', '', true, true, true)",
                doctorProfile, doctorAccount);
        jdbc.update("insert into doctor_services (doctor_profile_id, service_id, active) values (?, ?, true)",
                doctorProfile, serviceId);
        // This shift is explicitly published and contains the slot selected by each test.
        shiftId = UUID.randomUUID();
        jdbc.update("insert into work_shifts (id, staff_profile_id, starts_at, ends_at, booking_published_at) "
                        + "values (?, ?, ?, ?, ?)",
                shiftId, doctorProfile, Timestamp.from(NOW.minusSeconds(3600)),
                Timestamp.from(NOW.plusSeconds(8 * 3600L)), Timestamp.from(NOW.minusSeconds(3600)));
    }

    @Test
    void concurrentWalkInReplayCreatesExactlyOneVisitAndReception() throws Exception {
        UUID sharedReceptionist = receptionist;
        UUID sharedPatient = patientProfile;
        String idempotencyKey = "t033-race-" + UUID.randomUUID();
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        AtomicReference<Throwable> failure = new AtomicReference<>();
        ExecutorService workers = Executors.newFixedThreadPool(2);
        try {
            var first = workers.submit(() -> raceWalkIn(sharedReceptionist, sharedPatient, idempotencyKey, ready, start, failure));
            var second = workers.submit(() -> raceWalkIn(sharedReceptionist, sharedPatient, idempotencyKey, ready, start, failure));
            org.junit.jupiter.api.Assertions.assertTrue(ready.await(10, TimeUnit.SECONDS));
            start.countDown();
            first.get(20, TimeUnit.SECONDS);
            second.get(20, TimeUnit.SECONDS);
            if (failure.get() != null) throw new AssertionError("Concurrent WALK_IN replay failed", failure.get());
            assertEquals(1, jdbc.queryForObject("select count(*) from visits v join idempotency_records r on r.resource_id = v.id and r.scope = 'WALK_IN_VISIT' where v.created_by_account_id = ? and r.idempotency_key = ?", Integer.class,
                    sharedReceptionist, idempotencyKey));
            UUID createdVisit = jdbc.queryForObject("select v.id from visits v join idempotency_records r on r.resource_id = v.id and r.scope = 'WALK_IN_VISIT' where v.created_by_account_id = ? and r.idempotency_key =?", UUID.class,
                    sharedReceptionist, idempotencyKey);
            assertEquals(1, jdbc.queryForObject("select count(*) from visits where id = ? "
                    + "and patient_profile_id = ? and created_by_account_id = ? and arrived_at = ?", Integer.class,
                    createdVisit, sharedPatient, sharedReceptionist, Timestamp.from(NOW)));
            visitIds.add(createdVisit);
        } finally {
            start.countDown();
            workers.shutdownNow();
        }
    }

    @Test
    void sameKeyFromAnotherReceptionistCreatesOwnVisitForDifferentPatient() {
        secondReceptionist = account(AccountType.RECEPTIONIST, "second-receptionist");
        var first = walkIns.create(walkInCommand(receptionist, "t043-shared-key"));
        visitIds.add(first.visitId());
        var secondCommand = walkInCommandAt(secondReceptionist, otherPatientProfile, "t043-shared-key",
                NOW.plusSeconds(3600));
        var second = walkIns.create(secondCommand);
        visitIds.add(second.visitId());
        org.junit.jupiter.api.Assertions.assertNotEquals(first.visitId(), second.visitId());
        assertEquals(2, jdbc.queryForObject("select count(*) from visits v join idempotency_records r on r.resource_id = v.id and r.scope = 'WALK_IN_VISIT' where r.idempotency_key = 't043-shared-key' and v.created_by_account_id in (?, ?)", Integer.class, receptionist, secondReceptionist));
        assertEquals(otherPatientProfile, second.patientProfileId());
        assertEquals(second.visitId(), walkIns.create(secondCommand).visitId());
    }

    @Test
    void rejectsSequentialDuplicateWithDifferentKeyWithoutWritingEvidence() throws Exception {
        jdbc.update("update clinic_services set price = 250000 where id = ?", serviceId);
        var created = walkIns.create(walkInCommand(receptionist, "t043-first"));
        visitIds.add(created.visitId());

        mvc.perform(create(patientProfile, null, "t043-duplicate", receptionist, AccountType.RECEPTIONIST))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("PATIENT_HAS_OPEN_VISIT"));

        assertSingleWalkInEvidence("PENDING_PAYMENT");
    }

    @Test
    void concurrentRequestsFromDifferentReceptionistsWithDifferentKeysCreateOneOpenVisit() throws Exception {
        secondReceptionist = account(AccountType.RECEPTIONIST, "second-receptionist");
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService workers = Executors.newFixedThreadPool(2);
        try {
            var first = workers.submit(() -> createAtBarrier(receptionist, "t043-race-a", ready, start));
            var second = workers.submit(() -> createAtBarrier(secondReceptionist, "t043-race-b", ready, start));
            assertTrue(ready.await(10, TimeUnit.SECONDS));
            start.countDown();
            var responses = List.of(first.get(20, TimeUnit.SECONDS), second.get(20, TimeUnit.SECONDS));
            visitIds.addAll(jdbc.queryForList("select id from visits where patient_profile_id = ?", UUID.class,
                    patientProfile));
            assertEquals(List.of(201, 409), responses.stream()
                    .map(result -> result.getResponse().getStatus()).sorted().toList());
            var rejected = responses.stream().filter(result -> result.getResponse().getStatus() == 409)
                    .findFirst().orElseThrow();
            jsonPath("$.error.code").value("PATIENT_HAS_OPEN_VISIT").match(rejected);
            assertSingleWalkInEvidence("WAITING");
        } finally {
            start.countDown();
            workers.shutdownNow();
        }
    }

    @Test
    void rejectsWalkInWhenAnEarlierScheduledVisitIsOpen() throws Exception {
        UUID appointment = insertAppointment(patientProfile, patientAccount);
        mvc.perform(checkIn(appointment, "t043-scheduled-check-in"))
                .andExpect(status().isOk());
        UUID visit = jdbc.queryForObject("select visit_id from appointments where id = ?", UUID.class, appointment);
        visitIds.add(visit);
        testClock.set(NOW.plusSeconds(3 * 3600)); // Next clinic date, with the doctor still on shift.

        mvc.perform(create(patientProfile, null, "t043-scheduled-open", receptionist, AccountType.RECEPTIONIST))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("PATIENT_HAS_OPEN_VISIT"));
        assertEquals(List.of(visit), jdbc.queryForList("select id from visits where patient_profile_id = ?",
                UUID.class, patientProfile));
    }

    @Test
    void rejectsScheduledCheckInWhenWalkInAlreadyExists() throws Exception {
        UUID appointment = insertAppointment(patientProfile, patientAccount);
        var created = walkIns.create(walkInCommand(receptionist, "t043-walk-in-first"));
        visitIds.add(created.visitId());

        mvc.perform(checkIn(appointment, "t043-blocked-check-in"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("PATIENT_HAS_OPEN_VISIT"));
        assertUnchangedAppointment(appointment);
        assertSingleWalkInEvidence("WAITING");
    }

    @Test
    void competingWalkInAndScheduledCheckInLeaveOneOpenVisit() throws Exception {
        UUID appointment = insertAppointment(patientProfile, patientAccount);
        var outcomes = raceRequests(create(patientProfile, null, "t043-mixed-walk-in", receptionist,
                AccountType.RECEPTIONIST), checkIn(appointment, "t043-mixed-check-in"));
        var walkIn = outcomes.get(0);
        var scheduled = outcomes.get(1);
        UUID visit = trackSingleOpenVisit();

        if (walkIn.getResponse().getStatus() == 201) {
            assertOpenVisitConflict(scheduled);
            assertUnchangedAppointment(appointment);
            assertSingleWalkInEvidence("WAITING");
        } else {
            assertOpenVisitConflict(walkIn);
            status().isOk().match(scheduled);
            assertScheduledEvidence(appointment, visit);
            assertEquals(0, jdbc.queryForObject("select count(*) from idempotency_records where scope = 'WALK_IN_VISIT' "
                    + "and owner_id = ?", Integer.class, receptionist));
        }
    }

    @Test
    void competingCheckInsForDifferentAppointmentsOfSamePatientLeaveOneOpenVisit() throws Exception {
        UUID first = insertAppointment(patientProfile, patientAccount, NOW.plusSeconds(600));
        UUID second = insertAppointment(patientProfile, patientAccount);
        var outcomes = raceRequests(checkIn(first, "t043-scheduled-a"), checkIn(second, "t043-scheduled-b"));
        UUID visit = trackSingleOpenVisit();

        int winner = outcomes.get(0).getResponse().getStatus() == 200 ? 0 : 1;
        status().isOk().match(outcomes.get(winner));
        assertOpenVisitConflict(outcomes.get(1 - winner));
        var competingAppointments = List.of(first, second);
        assertScheduledEvidence(competingAppointments.get(winner), visit);
        assertUnchangedAppointment(competingAppointments.get(1 - winner));
    }

    @ParameterizedTest
    @ValueSource(strings = {"CLOSED", "INCOMPLETE"})
    void historicalVisitDoesNotBlockScheduledCheckIn(String historicalStatus) throws Exception {
        UUID appointment = insertAppointment(patientProfile, patientAccount);
        UUID historical = insertHistoricalVisit(historicalStatus);

        mvc.perform(checkIn(appointment, "t043-check-in-after-history")).andExpect(status().isOk());

        UUID visit = jdbc.queryForObject("select visit_id from appointments where id = ?", UUID.class, appointment);
        visitIds.add(visit);
        assertScheduledEvidence(appointment, visit);
        assertEquals(historicalStatus, jdbc.queryForObject("select status from visits where id = ?", String.class,
                historical));
    }

    @ParameterizedTest
    @ValueSource(strings = {"CLOSED", "INCOMPLETE"})
    void historicalVisitDoesNotBlockNewWalkIn(String statusValue) throws Exception {
        UUID historical = insertHistoricalVisit(statusValue);
        var created = walkIns.create(walkInCommand(receptionist, "t043-after-history"));
        visitIds.add(created.visitId());
        assertEquals("OPEN", jdbc.queryForObject("select status from visits where id = ?", String.class,
                created.visitId()));
        assertEquals(statusValue, jdbc.queryForObject("select status from visits where id = ?", String.class,
                historical));
    }

    private UUID insertHistoricalVisit(String statusValue) {
        UUID historical = UUID.randomUUID();
        visitIds.add(historical);
        Timestamp earlier = Timestamp.from(NOW.minusSeconds(8 * 86_400));
        jdbc.update("insert into visits (id, patient_profile_id, source, arrived_at, checked_in_at, "
                        + "created_by_account_id, status, incomplete_at) values (?, ?, 'WALK_IN', ?, ?, ?, ?, ?)",
                historical, patientProfile, earlier, earlier, receptionist, statusValue,
                "INCOMPLETE".equals(statusValue) ? Timestamp.from(NOW.minusSeconds(3600)) : null);

        return historical;
    }

    @Test
    void walkInQueueWritesEntryAndCareStartedAudit() {
        var created = walkIns.create(walkInCommand(receptionist, "t043-queue-audit"));
        visitIds.add(created.visitId());
        queueExit.exit(new fu.fa26.sep490.g58.otcms_be.visit.service.ExitWalkInReceptionQueueCommand(
                created.visitId(), doctorAccount, fu.fa26.sep490.g58.otcms_be.common.security.AccountRole.DOCTOR,
                "CARE_STARTED", NOW, CORRELATION));
        assertEquals(List.of("CARE_STARTED", "WAITING"), jdbc.queryForList("select action from audit_logs where source = 'walk_in_reception_queue_history' and entity_id = ? order by action", String.class, created.visitId()));
        UUID entryId = jdbc.queryForObject("select id from queue_entries where stage = 'RECEPTION' and visit_id = ?", UUID.class, created.visitId());
        assertEquals(2, jdbc.queryForObject("select count(*) from audit_logs where source = 'walk_in_reception_queue_history' and entity_id = ? and metadata->>'queueEntryId' = ?::text and correlation_id = ?", Integer.class, created.visitId(), entryId, CORRELATION));
        assertEquals(1, jdbc.queryForObject("select count(*) from audit_logs where source = 'walk_in_reception_queue_history' and entity_id = ? and action = 'CARE_STARTED' and actor_account_id = ? and metadata->>'fromStatus' = 'WAITING' and metadata->>'toStatus' = 'LEFT_RECEPTION'", Integer.class, created.visitId(), doctorAccount));
    }

    private fu.fa26.sep490.g58.otcms_be.visit.service.CreateWalkInVisitCommand walkInCommand(UUID actorId, String key) {
        return walkInCommand(actorId, patientProfile, key);
    }

    private fu.fa26.sep490.g58.otcms_be.visit.service.CreateWalkInVisitCommand walkInCommand(
            UUID actorId, UUID profile, String key) {
        return walkInCommandAt(actorId, profile, key, WALK_IN_SLOT);
    }

    private fu.fa26.sep490.g58.otcms_be.visit.service.CreateWalkInVisitCommand walkInCommandAt(
            UUID actorId, UUID profile, String key, Instant startTime) {
        return new fu.fa26.sep490.g58.otcms_be.visit.service.CreateWalkInVisitCommand(actorId,
                fu.fa26.sep490.g58.otcms_be.common.security.AccountRole.RECEPTIONIST, profile, null,
                doctorProfile, serviceId, shiftId, OffsetDateTime.ofInstant(startTime, ZoneId.of("UTC")),
                key, CORRELATION);
    }

    private MvcResult createAtBarrier(UUID actor, String key,
            CountDownLatch ready, CountDownLatch start) throws Exception {
        ready.countDown();
        assertTrue(start.await(10, TimeUnit.SECONDS));
        return mvc.perform(create(patientProfile, null, key, actor, AccountType.RECEPTIONIST)).andReturn();
    }

    private List<MvcResult> raceRequests(RequestBuilder first, RequestBuilder second) throws Exception {
        var ready = new CountDownLatch(2);
        var start = new CountDownLatch(1);
        var workers = Executors.newFixedThreadPool(2);
        try {
            var firstResult = workers.submit(() -> requestAtBarrier(first, ready, start));
            var secondResult = workers.submit(() -> requestAtBarrier(second, ready, start));
            assertTrue(ready.await(10, TimeUnit.SECONDS));
            start.countDown();
            return List.of(firstResult.get(20, TimeUnit.SECONDS), secondResult.get(20, TimeUnit.SECONDS));
        } finally {
            start.countDown();
            workers.shutdownNow();
        }
    }

    private MvcResult requestAtBarrier(RequestBuilder request, CountDownLatch ready, CountDownLatch start)
            throws Exception {
        ready.countDown();
        assertTrue(start.await(10, TimeUnit.SECONDS));
        return mvc.perform(request).andReturn();
    }

    private UUID trackSingleOpenVisit() {
        var rows = jdbc.queryForList("select id from visits where patient_profile_id = ?", UUID.class, patientProfile);
        visitIds.addAll(rows);
        assertEquals(1, rows.size());
        assertEquals("OPEN", jdbc.queryForObject("select status from visits where id = ?", String.class, rows.getFirst()));
        return rows.getFirst();
    }

    private void assertOpenVisitConflict(MvcResult result) throws Exception {
        status().isConflict().match(result);
        jsonPath("$.error.code").value("PATIENT_HAS_OPEN_VISIT").match(result);
    }

    private void assertUnchangedAppointment(UUID appointment) {
        assertEquals(1, jdbc.queryForObject("select count(*) from appointments where id = ? "
                + "and status = 'CONFIRMED' and visit_id is null", Integer.class, appointment));
        assertEquals(1, jdbc.queryForObject("select count(*) from audit_logs where source = 'appointment_audits' "
                + "and entity_id = ?", Integer.class, appointment));
        assertEquals(0, jdbc.queryForObject("select count(*) from idempotency_records where scope = 'APPOINTMENT_CHECKIN' "
                + "and resource_id = ?", Integer.class, appointment));
        assertNoBillingEvidence();
    }

    private void assertScheduledEvidence(UUID appointment, UUID visit) {
        assertEquals(1, jdbc.queryForObject("select count(*) from appointments where id = ? "
                + "and status = 'CHECKED_IN' and visit_id = ?", Integer.class, appointment, visit));
        assertEquals(1, jdbc.queryForObject("select count(*) from visits where id = ? and source = 'SCHEDULED' "
                + "and status = 'OPEN'", Integer.class, visit));
        assertEquals(List.of("EXAM"), jdbc.queryForList(
                "select stage from queue_entries where visit_id = ? order by stage", String.class, visit));
        assertEquals(1, jdbc.queryForObject("select count(*) from audit_logs where source = 'appointment_audits' "
                + "and entity_id = ? and action = 'STATUS_CHANGED'", Integer.class, appointment));
        assertEquals(0, jdbc.queryForObject("select count(*) from audit_logs where action = 'WALK_IN_CREATED' "
                + "and actor_account_id = ?", Integer.class, receptionist));
        assertEquals(1, jdbc.queryForObject("select count(*) from idempotency_records where scope = 'APPOINTMENT_CHECKIN' "
                + "and resource_id = ?", Integer.class, appointment));
        assertNoBillingEvidence();
    }

    private void assertSingleWalkInEvidence(String examStatus) {
        assertEquals(1, jdbc.queryForObject("select count(*) from visits where patient_profile_id = ?",
                Integer.class, patientProfile));
        UUID visit = jdbc.queryForObject("select id from visits where patient_profile_id = ? and status = 'OPEN'",
                UUID.class, patientProfile);
        assertEquals(List.of("EXAM", "RECEPTION"), jdbc.queryForList(
                "select stage from queue_entries where visit_id = ? order by stage", String.class, visit));
        assertEquals(examStatus, jdbc.queryForObject(
                "select status from queue_entries where visit_id = ? and stage = 'EXAM'", String.class, visit));
        assertEquals(1, jdbc.queryForObject("select count(*) from audit_logs where action = 'WALK_IN_CREATED' "
                + "and actor_account_id in (?, ?)", Integer.class,
                receptionist, secondReceptionist));
        assertEquals(1, jdbc.queryForObject("select count(*) from idempotency_records where scope = 'WALK_IN_VISIT' "
                + "and owner_id in (?, ?)", Integer.class, receptionist, secondReceptionist));
        assertNoBillingEvidence();
    }

    private void assertNoBillingEvidence() {
        assertEquals(0, jdbc.queryForObject("select count(*) from invoices where patient_profile_id = ?",
                Integer.class, patientProfile));
        assertEquals(0, jdbc.queryForObject("select count(*) from payment_attempts p "
                + "join invoices i on i.id = p.invoice_id where i.patient_profile_id = ?", Integer.class,
                patientProfile));
    }

    private void raceWalkIn(UUID actor, UUID patient, String key, CountDownLatch ready, CountDownLatch start,
            AtomicReference<Throwable> failure) {
        ready.countDown();
        try {
            if (!start.await(10, TimeUnit.SECONDS)) throw new IllegalStateException("Barrier timed out");
            mvc.perform(post("/api/v1/visits/walk-ins").with(csrf()).with(actor(actor, AccountType.RECEPTIONIST))
                    .header("Idempotency-Key", key).contentType("application/json")
                    .content(walkInJson(patient, null)))
                    .andExpect(status().isCreated());
        } catch (Throwable error) {
            failure.compareAndSet(null, error);
        }
    }

    @AfterEach
    void cleanUp() {
        jdbc.execute("drop trigger if exists tr_t043_fail_audit on audit_logs");
        jdbc.execute("drop function if exists reject_t043_audit_insert()");
        String triggerMode = jdbc.queryForObject("select tgenabled::text from pg_trigger "
                + "where tgrelid = 'audit_logs'::regclass and tgname = 'tr_audit_logs_immutable'", String.class);
        jdbc.execute("alter table audit_logs disable trigger tr_audit_logs_immutable");
        jdbc.execute("alter table audit_logs disable trigger tr_audit_logs_no_truncate");
        jdbc.execute("alter table audit_logs disable trigger tr_audit_logs_immutable");
        try {
            for (UUID appointmentId : appointmentIds) {
                jdbc.update("update appointments set status = 'CANCELLED', visit_id = null "
                        + "where id = ? and visit_id is not null", appointmentId);
            }
            for (UUID visitId : visitIds) {
                jdbc.update("delete from audit_logs where source = 'walk_in_reception_queue_history' and entity_id = ?", visitId);
                jdbc.update("delete from queue_entries where stage = 'RECEPTION' and visit_id = ?", visitId);

                jdbc.update("delete from audit_logs where source = 'visit_assignment_audits' and record_label = ?::text", visitId);
                jdbc.update("delete from visit_assignments where visit_id = ?", visitId);
                jdbc.update("delete from audit_logs where source = 'visit_audits' and record_label = ?::text", visitId);
                jdbc.update("delete from queue_entries where stage = 'EXAM' and visit_id = ?", visitId);
                jdbc.update("delete from visits where id = ?", visitId);
            }
            for (UUID appointmentId : appointmentIds) {
                jdbc.update("delete from audit_logs where source = 'appointment_audits' and entity_id = ?", appointmentId);
                jdbc.update("delete from appointments where id = ?", appointmentId);
            }
            if (doctorProfile != null) jdbc.update("delete from queue_entries where stage = 'EXAM' and doctor_profile_id = ?", doctorProfile);
            if (doctorProfile != null) jdbc.update("delete from work_shifts where staff_profile_id = ?", doctorProfile);
            if (doctorProfile != null) jdbc.update("delete from doctor_services where doctor_profile_id = ?", doctorProfile);
            if (serviceId != null) jdbc.update("delete from clinic_services where id = ?", serviceId);
            if (doctorProfile != null) jdbc.update("delete from staff_profiles where id = ?", doctorProfile);
            if (patientProfile != null) jdbc.update("delete from patient_profiles where id = ?", patientProfile);
            if (otherPatientProfile != null) jdbc.update("delete from patient_profiles where id = ?", otherPatientProfile);
            if (accountlessPatientProfile != null) jdbc.update("delete from patient_profiles where id = ?", accountlessPatientProfile);
            for (UUID id : new UUID[]{patientAccount, otherPatientAccount, doctorAccount, receptionist, secondReceptionist}) {
                if (id != null) jdbc.update("delete from accounts where id = ?", id);
            }
        } finally {
            restoreTrigger("tr_audit_logs_immutable", triggerMode);
            jdbc.execute("alter table audit_logs enable trigger tr_audit_logs_no_truncate");
        }
    }

    @Test
    void createsWalkInAndFourEvidenceRowsAtomicallyWithServerArrivalTime() throws Exception {
        mvc.perform(create(patientProfile, null, "t043-create", receptionist, AccountType.RECEPTIONIST))
                .andExpect(status().isCreated())
                .andExpect(header().string("X-Correlation-ID", CORRELATION))
                .andExpect(jsonPath("$.visitId").isNotEmpty())
                .andExpect(jsonPath("$.patientProfileId").value(patientProfile.toString()))
                .andExpect(jsonPath("$.priorAppointmentId").doesNotExist())
                .andExpect(jsonPath("$.arrivedAt").value(NOW.toString()))
                // The fixture service has price 0, so the walk-in is numbered at once.
                .andExpect(jsonPath("$.examStatus").value("WAITING"))
                .andExpect(jsonPath("$.queueNumber").value(1))
                .andExpect(jsonPath("$.doctorName").value("T043 Doctor"))
                .andReturn();
        // The ID is read from the persisted replay row so assertions cover the owner write path.
        UUID visitId = jdbc.queryForObject("select v.id from visits v join idempotency_records r on r.resource_id = v.id and r.scope = 'WALK_IN_VISIT' where v.created_by_account_id = ? and r.idempotency_key ='t043-create'", UUID.class, receptionist);
        visitIds.add(visitId);
        assertEquals("WALK_IN", jdbc.queryForObject("select source from visits where id = ?", String.class, visitId));
        assertEquals("OPEN", jdbc.queryForObject("select status from visits where id = ?", String.class, visitId));
        assertEquals(patientProfile, jdbc.queryForObject("select patient_profile_id from visits where id = ?", UUID.class, visitId));
        assertEquals(NOW, jdbc.queryForObject("select arrived_at from visits where id = ?", Timestamp.class, visitId).toInstant());
        assertEquals(NOW, jdbc.queryForObject("select checked_in_at from visits where id = ?", Timestamp.class, visitId).toInstant());
        assertEquals(1, jdbc.queryForObject("select count(*) from visits where id = ? and source = 'WALK_IN'", Integer.class, visitId));
        assertEquals(1, jdbc.queryForObject("select count(*) from audit_logs where source = 'visit_audits' and record_label = ?::text and actor_account_id = ? and action = 'WALK_IN_CREATED' and occurred_at = ? and correlation_id = ?", Integer.class,
                visitId, receptionist, Timestamp.from(NOW), CORRELATION));
        assertEquals(1, jdbc.queryForObject("select count(*) from visits where id = ?", Integer.class, visitId));
        assertEquals(1, jdbc.queryForObject("select count(*) from queue_entries where stage = 'EXAM' and visit_id = ? and status = 'WAITING' and queue_number = 1 and doctor_profile_id = ?", Integer.class,
                visitId, doctorProfile));
        assertEquals(1, jdbc.queryForObject("select count(*) from queue_entries where stage = 'RECEPTION' and visit_id = ? and status = 'WAITING'", Integer.class, visitId));
        assertEquals(1, jdbc.queryForObject("select count(*) from audit_logs h where h.source = 'walk_in_reception_queue_history' and h.entity_id = ? and h.metadata->>'toStatus' = 'WAITING' and h.actor_account_id = ? and h.correlation_id = ?", Integer.class, visitId, receptionist, CORRELATION));
        assertEquals(0, jdbc.queryForObject("select count(*) from appointments where visit_id = ?", Integer.class, visitId));
    }

    @Test
    void walkInReservationBlocksOnlineBookingForTheSamePublishedSlot() throws Exception {
        var created = walkIns.create(walkInCommand(receptionist, "t043-reserved-slot"));
        visitIds.add(created.visitId());

        assertEquals(1, jdbc.queryForObject("select count(*) from visit_assignments where visit_id = ? "
                        + "and doctor_profile_id = ? and status = 'RESERVED' and step_code = 'WALK_IN_SLOT' "
                        + "and starts_at = ? and ends_at = ?", Integer.class,
                created.visitId(), doctorProfile, Timestamp.from(WALK_IN_SLOT),
                Timestamp.from(WALK_IN_SLOT.plusSeconds(35 * 60L))));

        String booking = "{\"patientProfileId\":\"" + otherPatientProfile + "\",\"serviceId\":\"" + serviceId
                + "\",\"doctorId\":\"" + doctorProfile + "\",\"shiftId\":\"" + shiftId
                + "\",\"startTime\":\"" + WALK_IN_SLOT + "\",\"purpose\":\"T043 competing booking\"}";
        mvc.perform(post("/api/v1/appointments").with(actor(otherPatientAccount, AccountType.PATIENT)).with(csrf())
                        .contentType("application/json").content(booking))
                .andExpect(status().isConflict());

        assertEquals(0, jdbc.queryForObject("select count(*) from appointments where service_id = ? "
                        + "and doctor_profile_id = ? and start_time = ? and status = 'CONFIRMED'", Integer.class,
                serviceId, doctorProfile, Timestamp.from(WALK_IN_SLOT)));
    }

    @Test
    void concurrentWalkInAndOnlineBookingCannotClaimTheSamePublishedSlot() throws Exception {
        String booking = "{\"patientProfileId\":\"" + otherPatientProfile + "\",\"serviceId\":\"" + serviceId
                + "\",\"doctorId\":\"" + doctorProfile + "\",\"shiftId\":\"" + shiftId
                + "\",\"startTime\":\"" + WALK_IN_SLOT + "\",\"purpose\":\"T043 concurrent booking\"}";
        var walkInRequest = create(patientProfile, null, "t043-concurrent-slot", receptionist,
                AccountType.RECEPTIONIST);
        var appointmentRequest = post("/api/v1/appointments")
                .with(actor(otherPatientAccount, AccountType.PATIENT)).with(csrf())
                .contentType("application/json").content(booking);

        var responses = raceRequests(walkInRequest, appointmentRequest);
        var walkInResponse = responses.getFirst();
        var appointmentResponse = responses.get(1);
        assertEquals(List.of(201, 409), responses.stream()
                .map(response -> response.getResponse().getStatus()).sorted().toList());

        int appointments = jdbc.queryForObject("select count(*) from appointments where service_id = ? "
                        + "and doctor_profile_id = ? and start_time = ? and status = 'CONFIRMED'", Integer.class,
                serviceId, doctorProfile, Timestamp.from(WALK_IN_SLOT));
        int walkInReservations = jdbc.queryForObject("select count(*) from visit_assignments where doctor_profile_id = ? "
                        + "and starts_at = ? and status = 'RESERVED' and step_code = 'WALK_IN_SLOT'", Integer.class,
                doctorProfile, Timestamp.from(WALK_IN_SLOT));
        assertEquals(1, appointments + walkInReservations);
        assertEquals(walkInResponse.getResponse().getStatus() == 201 ? 1 : 0, walkInReservations);

        if (walkInResponse.getResponse().getStatus() == 201) {
            visitIds.add(jdbc.queryForObject("select id from visits where patient_profile_id = ? "
                    + "and created_by_account_id = ? and status = 'OPEN'", UUID.class, patientProfile, receptionist));
        } else {
            appointmentIds.add(jdbc.queryForObject("select id from appointments where service_id = ? "
                    + "and doctor_profile_id = ? and start_time = ? and status = 'CONFIRMED'", UUID.class,
                    serviceId, doctorProfile, Timestamp.from(WALK_IN_SLOT)));
        }
    }

    @Test
    void duplicateWalkInWithSameKeyReturnsSameVisit() throws Exception {
        String payload = walkInJson(patientProfile, null);
        var first = mvc.perform(createRequest(payload, "t043-replay", receptionist, AccountType.RECEPTIONIST))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        var replay = mvc.perform(createRequest(payload, "t043-replay", receptionist, AccountType.RECEPTIONIST))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        assertEquals(first, replay);
        UUID visitId = jdbc.queryForObject("select v.id from visits v join idempotency_records r on r.resource_id = v.id and r.scope = 'WALK_IN_VISIT' where v.created_by_account_id = ? and r.idempotency_key ='t043-replay'", UUID.class, receptionist);
        visitIds.add(visitId);
        assertEquals(1, jdbc.queryForObject("select count(*) from visits where id = ?", Integer.class, visitId));
        assertEquals(1, jdbc.queryForObject("select count(*) from visits where id = ?", Integer.class, visitId));
        assertEquals(1, jdbc.queryForObject("select count(*) from audit_logs where source = 'visit_audits' and record_label = ?::text", Integer.class, visitId));
        assertEquals(1, jdbc.queryForObject("select count(*) from queue_entries where stage = 'RECEPTION' and visit_id = ?",
                Integer.class, visitId));
    }

    @Test
    void createsQueuedWalkInForAccountlessPatientProfile() throws Exception {
        mvc.perform(create(accountlessPatientProfile, null, "t047-accountless", receptionist,
                        AccountType.RECEPTIONIST))
                .andExpect(status().isCreated());
        UUID visitId = jdbc.queryForObject("select v.id from visits v join idempotency_records r on r.resource_id = v.id and r.scope = 'WALK_IN_VISIT' where v.created_by_account_id = ? and r.idempotency_key ='t047-accountless'", UUID.class, receptionist);
        visitIds.add(visitId);
        assertEquals(accountlessPatientProfile, jdbc.queryForObject(
                "select patient_profile_id from visits where id = ?", UUID.class, visitId));
        assertEquals(1, jdbc.queryForObject("select count(*) from queue_entries where stage = 'RECEPTION' and visit_id = ? and status = 'WAITING'", Integer.class, visitId));
    }

    @Test
    void queueInsertFailureRollsBackWalkInReceptionAuditAndReplay() throws Exception {
        jdbc.execute("create function reject_t047_queue_insert() returns trigger language plpgsql as $$ begin "
                + "raise exception 'T047 injected queue failure' using errcode = 'P0001'; end; $$");
        jdbc.execute("create trigger tr_t047_fail_queue before insert on queue_entries "
                + "for each row execute function reject_t047_queue_insert()");
        try {
            mvc.perform(create(patientProfile, null, "t047-rollback", receptionist, AccountType.RECEPTIONIST))
                    .andExpect(status().isServiceUnavailable())
                    .andExpect(jsonPath("$.error.code").value("DEPENDENCY_UNAVAILABLE"));
        } finally {
            jdbc.execute("drop trigger if exists tr_t047_fail_queue on queue_entries");
            jdbc.execute("drop function if exists reject_t047_queue_insert()");
        }
        assertEquals(0, jdbc.queryForObject("select count(*) from visits where created_by_account_id = ?",
                Integer.class, receptionist));
        assertEquals(0, jdbc.queryForObject("select count(*) from visits where created_by_account_id = ?",
                Integer.class, receptionist));
        assertEquals(0, jdbc.queryForObject("select count(*) from audit_logs where source = 'visit_audits' and actor_account_id = ?",
                Integer.class, receptionist));
        assertEquals(0, jdbc.queryForObject("select count(*) from visits where created_by_account_id = ?",
                Integer.class, receptionist));
        assertEquals(0, jdbc.queryForObject("select count(*) from queue_entries q join visits v on v.id = q.visit_id where q.stage = 'RECEPTION' and v.created_by_account_id = ?", Integer.class, receptionist));
    }

    @Test
    void rejectsSameKeyWithDifferentRequestAndLeavesFirstVisitUnchanged() throws Exception {
        mvc.perform(create(patientProfile, null, "t043-conflict", receptionist, AccountType.RECEPTIONIST))
                .andExpect(status().isCreated());
        UUID visitId = jdbc.queryForObject("select v.id from visits v join idempotency_records r on r.resource_id = v.id and r.scope = 'WALK_IN_VISIT' where v.created_by_account_id = ? and r.idempotency_key ='t043-conflict'", UUID.class, receptionist);
        visitIds.add(visitId);
        mvc.perform(create(otherPatientProfile, null, "t043-conflict", receptionist, AccountType.RECEPTIONIST))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("IDEMPOTENCY_CONFLICT"));
        assertEquals(1, jdbc.queryForObject("select count(*) from visits where created_by_account_id = ?", Integer.class, receptionist));
    }

    @Test
    void deniesNonReceptionistAndMapsMissingPatientToScopedNotFound() throws Exception {
        mvc.perform(create(patientProfile, null, "t043-denied", patientAccount, AccountType.PATIENT))
                .andExpect(status().isForbidden());
        mvc.perform(create(UUID.randomUUID(), null, "t043-missing", receptionist, AccountType.RECEPTIONIST))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code").value("RESOURCE_NOT_FOUND"));
        assertEquals(0, jdbc.queryForObject("select count(*) from visits where created_by_account_id = ?", Integer.class, receptionist));
        assertEquals(0, jdbc.queryForObject("select count(*) from visits where created_by_account_id = ?", Integer.class, receptionist));
        assertEquals(0, jdbc.queryForObject("select count(*) from queue_entries q join visits v on v.id = q.visit_id where q.stage = 'RECEPTION' and v.created_by_account_id = ?", Integer.class, receptionist));
    }

    @Test
    void priorAppointmentMustBelongToTheSuppliedPatient() throws Exception {
        UUID otherPatientAppointment = insertAppointment(otherPatientProfile, otherPatientAccount);
        mvc.perform(create(patientProfile, otherPatientAppointment, "t043-wrong-prior", receptionist,
                        AccountType.RECEPTIONIST))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code").value("RESOURCE_NOT_FOUND"));
        assertEquals("CONFIRMED", jdbc.queryForObject("select status from appointments where id = ?", String.class,
                otherPatientAppointment));
        assertEquals(0, jdbc.queryForObject("select count(*) from visits where created_by_account_id = ?", Integer.class, receptionist));
        assertEquals(0, jdbc.queryForObject("select count(*) from visits where created_by_account_id = ?", Integer.class, receptionist));
        assertEquals(0, jdbc.queryForObject("select count(*) from queue_entries q join visits v on v.id = q.visit_id where q.stage = 'RECEPTION' and v.created_by_account_id = ?", Integer.class, receptionist));
    }

    @Test
    void auditRowsRejectUpdateDeleteAndTruncate() throws Exception {
        mvc.perform(create(patientProfile, null, "t043-immutable", receptionist, AccountType.RECEPTIONIST))
                .andExpect(status().isCreated());
        UUID visitId = jdbc.queryForObject("select v.id from visits v join idempotency_records r on r.resource_id = v.id and r.scope = 'WALK_IN_VISIT' where v.created_by_account_id = ? and r.idempotency_key ='t043-immutable'", UUID.class, receptionist);
        visitIds.add(visitId);
        assertThrows(DataAccessException.class, () -> jdbc.update("update audit_logs set action = 'CHANGED' where record_label = ?::text", visitId));
        assertThrows(DataAccessException.class, () -> jdbc.update("delete from audit_logs where source = 'visit_audits' and record_label = ?::text", visitId));
        assertThrows(DataAccessException.class, () -> jdbc.execute("truncate audit_logs"));
        assertEquals(1, jdbc.queryForObject("select count(*) from audit_logs where source = 'visit_audits' and record_label = ?::text", Integer.class, visitId));
    }

    @Test
    void auditFailureRollsBackVisitReceptionAndReplay() throws Exception {
        jdbc.execute("create function reject_t043_audit_insert() returns trigger language plpgsql as $$ begin "
                + "raise exception 'T043 injected audit failure' using errcode = 'P0001'; end; $$");
        jdbc.execute("create trigger tr_t043_fail_audit before insert on audit_logs for each row "
                + "execute function reject_t043_audit_insert()");
        mvc.perform(create(patientProfile, null, "t043-rollback", receptionist, AccountType.RECEPTIONIST))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.error.code").value("DEPENDENCY_UNAVAILABLE"));
        assertEquals(0, jdbc.queryForObject("select count(*) from visits where created_by_account_id = ?", Integer.class, receptionist));
        assertEquals(0, jdbc.queryForObject("select count(*) from visits where created_by_account_id = ?", Integer.class, receptionist));
        assertEquals(0, jdbc.queryForObject("select count(*) from audit_logs where source = 'visit_audits' and actor_account_id = ?", Integer.class, receptionist));
        assertEquals(0, jdbc.queryForObject("select count(*) from visits where created_by_account_id = ?", Integer.class, receptionist));
    }

    private MockHttpServletRequestBuilder create(UUID profileId, UUID priorAppointmentId, String key, UUID actor,
            AccountType role) {
        return createRequest(walkInJson(profileId, priorAppointmentId), key, actor, role);
    }

    /** Request body includes the selected published shift and slot for this test's walk-in. */
    private String walkInJson(UUID profileId, UUID priorAppointmentId) {
        return "{\"patientProfileId\":\"" + profileId + "\""
                + (priorAppointmentId == null ? "" : ",\"priorAppointmentId\":\"" + priorAppointmentId + "\"")
                + ",\"doctorProfileId\":\"" + doctorProfile + "\",\"serviceId\":\"" + serviceId
                + "\",\"shiftId\":\"" + shiftId + "\",\"startTime\":\"" + WALK_IN_SLOT + "\"}";
    }

    private MockHttpServletRequestBuilder createRequest(String payload, String key, UUID actor, AccountType role) {
        return post("/api/v1/visits/walk-ins").with(actor(actor, role)).with(csrf())
                .header("Idempotency-Key", key).header("X-Correlation-ID", CORRELATION)
                .contentType("application/json").content(payload);
    }

    private UUID insertAppointment(UUID patientId, UUID patientOwnerAccountId) {
        return insertAppointment(patientId, patientOwnerAccountId, NOW.plusSeconds(3600));
    }

    private UUID insertAppointment(UUID patientId, UUID patientOwnerAccountId, Instant start) {
        UUID id = UUID.randomUUID();
        appointmentIds.add(id);
        jdbc.update("insert into appointments (id, patient_profile_id, service_id, doctor_profile_id, status, "
                        + "booking_source, purpose, start_time, end_time, duration_minutes, buffer_minutes, created_by_account_id) "
                        + "values (?, ?, ?, ?, 'CONFIRMED', 'PATIENT_ONLINE', 'T043 prior appointment', ?, ?, 30, 5, ?)",
                id, patientId, serviceId, doctorProfile, Timestamp.from(start), Timestamp.from(start.plusSeconds(1800)),
                patientOwnerAccountId);
        jdbc.update("insert into audit_logs (entity_id, actor_account_id, actor_type, action, source, category, record_type, "
                        + "after_state, occurred_at, correlation_id) values (?, ?, 'PATIENT', 'CREATED', "
                        + "'appointment_audits', 'APPOINTMENT', 'APPOINTMENT', "
                        + "jsonb_build_object('status', 'CONFIRMED', 'doctorProfileId', cast(? as uuid), "
                        + "'startTime', cast(? as timestamptz), 'endTime', cast(? as timestamptz)), ?, ?)",
                id, patientOwnerAccountId, doctorProfile, Timestamp.from(start), Timestamp.from(start.plusSeconds(1800)),
                Timestamp.from(NOW), UUID.randomUUID().toString());
        return id;
    }

    private MockHttpServletRequestBuilder checkIn(UUID appointment, String key) {
        return post("/api/v1/appointments/{id}/check-in", appointment)
                .with(actor(receptionist, AccountType.RECEPTIONIST)).with(csrf())
                .header("Idempotency-Key", key).header("X-Correlation-ID", CORRELATION)
                .contentType("application/json")
                .content("{\"verifiedPatientProfileId\":\"" + patientProfile + "\"}");
    }

    private UUID account(AccountType type, String suffix) {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into accounts (id, normalized_email, account_type, status, created_at, updated_at) "
                        + "values (?, ?, ?, 'ACTIVE', ?, ?)", id,
                "t043-" + suffix + "-" + id + "@example.test", type.name(), Timestamp.from(NOW), Timestamp.from(NOW));
        return id;
    }

    private UUID patient(UUID accountId, String name) {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into patient_profiles (id, account_id, full_name, phone_canonical, phone_owner_type, "
                        + "date_of_birth, gender) values (?, ?, ?, ?, 'PATIENT', '1990-01-01', 'OTHER')",
                id, accountId, name, "+848" + UUID.randomUUID().toString().replace("-", "").substring(0, 9));
        return id;
    }

    private RequestPostProcessor actor(UUID id, AccountType type) {
        var principal = new AuthenticatedAccount(id,
                fu.fa26.sep490.g58.otcms_be.common.security.AccountRole.valueOf(type.name()), UUID.randomUUID());
        return authentication(new UsernamePasswordAuthenticationToken(principal, null,
                List.of(new SimpleGrantedAuthority("ROLE_" + type.name()))));
    }

    private void restoreTrigger(String trigger, String mode) {
        switch (mode) {
            case "D" -> jdbc.execute("alter table audit_logs disable trigger " + trigger);
            case "R" -> jdbc.execute("alter table audit_logs enable replica trigger " + trigger);
            case "A" -> jdbc.execute("alter table audit_logs enable always trigger " + trigger);
            default -> jdbc.execute("alter table audit_logs enable trigger " + trigger);
        }
    }

    private void restoreAppointmentAuditTrigger(String mode) {
        switch (mode) {
            case "D" -> jdbc.execute("alter table audit_logs disable trigger tr_audit_logs_immutable");
            case "R" -> jdbc.execute("alter table audit_logs enable replica trigger tr_audit_logs_immutable");
            case "A" -> jdbc.execute("alter table audit_logs enable always trigger tr_audit_logs_immutable");
            default -> jdbc.execute("alter table audit_logs enable trigger tr_audit_logs_immutable");
        }
    }

    private void purgeStaleT043Fixtures() {
        String visitAuditMode = jdbc.queryForObject("select tgenabled::text from pg_trigger "
                + "where tgrelid = 'audit_logs'::regclass and tgname = 'tr_audit_logs_immutable'", String.class);
        jdbc.execute("alter table audit_logs disable trigger tr_audit_logs_immutable");
        try {
            String oldAccounts = "select id from accounts where normalized_email like 't043-%@example.test'";
            String oldVisits = "select id from visits where created_by_account_id in (" + oldAccounts + ")";
            String oldAppointments = "select id from appointments where service_id in "
                    + "(select id from clinic_services where name = 'T043 Service') or created_by_account_id in ("
                    + oldAccounts + ")";

            jdbc.update("delete from audit_logs where source = 'visit_audits' and record_label in (select id::text from (" + oldVisits + ") fixture_visits)");
            jdbc.update("delete from queue_entries where stage = 'EXAM' and (visit_id in (" + oldVisits
                    + ") or doctor_profile_id in (select id from staff_profiles where account_id in (" + oldAccounts + ")))");
            jdbc.update("delete from queue_entries where stage = 'RECEPTION' and visit_id in (" + oldVisits + ")");
            jdbc.update("delete from audit_logs where source in ('visit_assignment_audits', 'walk_in_reception_queue_history') and record_label in (select id::text from (" + oldVisits + ") fixture_visits)");
            jdbc.update("delete from visit_assignments where visit_id in (" + oldVisits + ")");
            jdbc.update("delete from visits where id in (" + oldVisits + ")");
            jdbc.update("delete from audit_logs where source = 'appointment_audits' and entity_id in (" + oldAppointments + ")");
            jdbc.update("delete from appointments where id in (" + oldAppointments + ")");
            jdbc.update("delete from work_shifts where staff_profile_id in "
                    + "(select id from staff_profiles where account_id in (" + oldAccounts + "))");
            jdbc.update("delete from doctor_services where doctor_profile_id in "
                    + "(select id from staff_profiles where account_id in (" + oldAccounts + "))");
            jdbc.update("delete from clinic_services where name = 'T043 Service'");
            jdbc.update("delete from staff_profiles where account_id in (" + oldAccounts + ")");
            jdbc.update("delete from patient_profiles where account_id in (" + oldAccounts + ")");
            jdbc.update("delete from accounts where id in (" + oldAccounts + ")");
        } finally {
            restoreTrigger("tr_audit_logs_immutable", visitAuditMode);
        }
    }

    @TestConfiguration
    static class FixedClockConfiguration {
        @Bean @Primary MutableTestClock t043Clock() { return new MutableTestClock(NOW); }
    }

    static final class MutableTestClock extends Clock {
        private final AtomicReference<Instant> instant;
        MutableTestClock(Instant initial) { instant = new AtomicReference<>(initial); }
        void set(Instant value) { instant.set(value); }
        @Override public ZoneId getZone() { return ZoneId.of("UTC"); }
        @Override public Clock withZone(ZoneId zone) { return this; }
        @Override public Instant instant() { return instant.get(); }
    }
}
