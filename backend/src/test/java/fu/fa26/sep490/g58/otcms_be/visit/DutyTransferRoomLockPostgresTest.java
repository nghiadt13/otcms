package fu.fa26.sep490.g58.otcms_be.visit;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import fu.fa26.sep490.g58.otcms_be.support.LocalPostgresTest;
import fu.fa26.sep490.g58.otcms_be.visit.repository.VisitRoomJpaRepository;
import fu.fa26.sep490.g58.otcms_be.visit.service.VisitDutyTransferService;
import fu.fa26.sep490.g58.otcms_be.visit.service.VisitExamQueueService;
import fu.fa26.sep490.g58.otcms_be.visit.service.QueueStateMachine;
import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.visit.exception.VisitOperationException;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** Exercises the room lock shared by duty transfers and the queue's call-next path. */
@SpringBootTest
@LocalPostgresTest
class DutyTransferRoomLockPostgresTest {
    @Autowired JdbcTemplate jdbc;
    @Autowired VisitDutyTransferService transfers;
    @Autowired VisitRoomJpaRepository rooms;
    @Autowired VisitExamQueueService examQueue;
    @Autowired QueueStateMachine queueState;
    @Autowired PlatformTransactionManager transactionManager;

    @Test
    void queueRoomLockWaitsForDutyTransferTransaction() throws Exception {
        UUID roomId = UUID.randomUUID();
        jdbc.update("insert into rooms (id, room_code, display_label, room_type, active) values (?, ?, ?, 'EXAMINATION', true)",
                roomId, "DT-" + roomId.toString().substring(0, 8), "Duty transfer test");
        var locked = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var contenderStarted = new CountDownLatch(1);
        var contenderAcquired = new CountDownLatch(1);
        try (var pool = Executors.newFixedThreadPool(2)) {
            var holder = pool.submit(() -> new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
                assertFalse(transfers.lockAndHasActiveRoomUse(roomId));
                locked.countDown();
                try {
                    if (!release.await(10, TimeUnit.SECONDS)) throw new AssertionError("Test did not release lock");
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    throw new AssertionError(e);
                }
            }));
            assertTrue(locked.await(10, TimeUnit.SECONDS));
            var contender = pool.submit(() -> new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
                contenderStarted.countDown();
                rooms.findByIdForUpdate(roomId).orElseThrow();
                contenderAcquired.countDown();
            }));
            assertTrue(contenderStarted.await(10, TimeUnit.SECONDS));
            try {
                assertFalse(contenderAcquired.await(500, TimeUnit.MILLISECONDS), "Room lock must serialize queue calls");
            } finally {
                release.countDown();
            }
            holder.get(10, TimeUnit.SECONDS);
            contender.get(10, TimeUnit.SECONDS);
            assertTrue(contenderAcquired.await(1, TimeUnit.SECONDS));
        } finally {
            release.countDown();
            jdbc.update("delete from rooms where id = ?", roomId);
        }
    }

    @Test
    void patientCalledAfterPreviewCannotBeTransferredAndEarlierWriteRollsBack() throws Exception {
        UUID room = UUID.randomUUID();
        UUID doctorAccount = UUID.randomUUID();
        UUID doctor = UUID.randomUUID();
        UUID receptionist = UUID.randomUUID();
        UUID patient = UUID.randomUUID();
        UUID visit = UUID.randomUUID();
        UUID entry = UUID.randomUUID();
        String roomLabel = "Duty transfer call test";
        jdbc.update("insert into rooms (id, room_code, display_label, room_type, active) values (?, ?, ?, 'EXAMINATION', true)",
                room, "DC-" + room.toString().substring(0, 8), roomLabel);
        jdbc.update("insert into accounts (id, normalized_email, account_type, status, created_at, updated_at) values (?, ?, 'DOCTOR', 'ACTIVE', now(), now())",
                doctorAccount, doctorAccount + "@example.test");
        jdbc.update("insert into accounts (id, normalized_email, account_type, status, created_at, updated_at) values (?, ?, 'RECEPTIONIST', 'ACTIVE', now(), now())",
                receptionist, receptionist + "@example.test");
        jdbc.update("insert into staff_profiles (id, account_id, is_doctor, display_name, specialties, qualifications, biography, consultation_information) values (?, ?, true, 'Doctor', '', '', '', '')", doctor, doctorAccount);
        jdbc.update("insert into patient_profiles (id, full_name, date_of_birth, gender) values (?, 'Patient', '1990-01-01', 'OTHER')", patient);
        jdbc.update("insert into visits (id, patient_profile_id, source, arrived_at, checked_in_at, created_by_account_id) values (?, ?, 'WALK_IN', now(), now(), ?)", visit, patient, receptionist);
        jdbc.update("insert into queue_entries (id, visit_id, stage, status, doctor_profile_id, room_id, clinic_date, queue_number, entered_at, sort_order) values (?, ?, 'EXAM', 'WAITING', ?, ?, ?, 1, now(), 1)",
                entry, visit, doctor, room, LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")));
        try (var pool = Executors.newSingleThreadExecutor()) {
            assertThrows(VisitOperationException.class, () -> new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
                assertTrue(examQueue.find(visit).isPresent()); // Loaded before the patient is called.
                try {
                    pool.submit(() -> queueState.callNext(room, "EXAM",
                            new AuthenticatedAccount(receptionist, AccountRole.RECEPTIONIST, UUID.randomUUID())))
                            .get(10, TimeUnit.SECONDS);
                } catch (Exception e) {
                    throw new AssertionError(e);
                }
                jdbc.update("update rooms set display_label = 'uncommitted change' where id = ?", room);
                examQueue.transferWaitingForDuty(visit, doctor, UUID.randomUUID(), room);
            }));
            assertEquals("CALLED", jdbc.queryForObject("select status from queue_entries where id = ?", String.class, entry));
            assertEquals(doctor, jdbc.queryForObject("select doctor_profile_id from queue_entries where id = ?", UUID.class, entry));
            assertEquals(roomLabel, jdbc.queryForObject("select display_label from rooms where id = ?", String.class, room));
        } finally {
            jdbc.update("delete from queue_entries where id = ?", entry);
            jdbc.update("delete from visits where id = ?", visit);
            jdbc.update("delete from patient_profiles where id = ?", patient);
            jdbc.update("delete from staff_profiles where id = ?", doctor);
            jdbc.update("delete from accounts where id in (?, ?)", receptionist, doctorAccount);
            jdbc.update("delete from rooms where id = ?", room);
        }
    }
}
