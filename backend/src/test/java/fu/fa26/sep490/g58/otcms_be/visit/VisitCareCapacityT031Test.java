package fu.fa26.sep490.g58.otcms_be.visit;

import fu.fa26.sep490.g58.otcms_be.visit.service.impl.VisitAuditRecorder;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.appointment.service.CheckVisitReservationCapacityService;
import fu.fa26.sep490.g58.otcms_be.common.service.CoordinationGuardService;
import fu.fa26.sep490.g58.otcms_be.staff.service.DoctorProfileIdentityQueryService;
import fu.fa26.sep490.g58.otcms_be.visit.config.VisitCareProperties;
import fu.fa26.sep490.g58.otcms_be.visit.exception.VisitOperationException;
import fu.fa26.sep490.g58.otcms_be.visit.model.entity.VisitCareAssignmentJpaEntity;
import fu.fa26.sep490.g58.otcms_be.visit.model.RoomReservationPlan;
import fu.fa26.sep490.g58.otcms_be.visit.repository.VisitCareAssignmentRepository;
import fu.fa26.sep490.g58.otcms_be.visit.service.VisitExamQueueService;
import fu.fa26.sep490.g58.otcms_be.visit.service.VisitRoomCapacityService;
import fu.fa26.sep490.g58.otcms_be.visit.service.ExitWalkInReceptionQueueCommand;
import fu.fa26.sep490.g58.otcms_be.visit.service.ExitWalkInReceptionQueueService;
import fu.fa26.sep490.g58.otcms_be.visit.service.CompleteWalkInCareStepCommand;
import fu.fa26.sep490.g58.otcms_be.visit.service.ExtendVisitCareAssignmentCommand;
import fu.fa26.sep490.g58.otcms_be.visit.service.StartWalkInCareStepCommand;
import fu.fa26.sep490.g58.otcms_be.visit.service.impl.ManageVisitCareAssignmentServiceImpl;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/**
 * Care start and extension rules. A start no longer checks time windows, doctor overlap or rooms: the exam queue
 * decides doctor conflicts (plans/261111-0208-visit-flow-r3, BE-4 R2).
 */
class VisitCareCapacityT031Test {
    private static final Instant NOW = Instant.parse("2026-10-19T10:00:00Z");
    private final UUID visitId = UUID.randomUUID();
    private final UUID patientId = UUID.randomUUID();
    private final UUID doctorId = UUID.randomUUID();
    private final UUID doctorAccountId = UUID.randomUUID();
    private final UUID appointmentId = UUID.randomUUID();
    private final UUID assignmentId = UUID.randomUUID();
    private final CoordinationGuardService guard = mock(CoordinationGuardService.class);
    private final DoctorProfileIdentityQueryService doctors = mock(DoctorProfileIdentityQueryService.class);
    private final CheckVisitReservationCapacityService appointments = mock(CheckVisitReservationCapacityService.class);
    private final VisitCareAssignmentRepository assignments = mock(VisitCareAssignmentRepository.class);
    private final VisitAuditRecorder audits = mock(VisitAuditRecorder.class);
    private final VisitRoomCapacityService rooms = mock(VisitRoomCapacityService.class);
    private final VisitCareProperties properties = new VisitCareProperties();
    private final ExitWalkInReceptionQueueService queueExit = mock(ExitWalkInReceptionQueueService.class);
    private final VisitExamQueueService examQueue = mock(VisitExamQueueService.class);
    private final ManageVisitCareAssignmentServiceImpl service = new ManageVisitCareAssignmentServiceImpl(guard,
            doctors, appointments, assignments, audits, rooms, properties, queueExit, examQueue,
            Clock.fixed(NOW, ZoneOffset.UTC));

    @BeforeEach
    void setUp() {
        properties.setCareStepDurationMinutes(java.util.Map.of("CONSULTATION", 30, "RESULT_REVIEW", 15));
        properties.setCareStepRoomCapability(java.util.Map.of("CONSULTATION", "NONE", "RESULT_REVIEW", "NONE"));
        when(rooms.prepare(any(), any(), any(), any())).thenAnswer(invocation ->
                new RoomReservationPlan(null, null, invocation.getArgument(0), "NONE",
                        invocation.getArgument(1), invocation.getArgument(2), invocation.getArgument(2), 0));
        when(doctors.findDoctorProfileId(doctorAccountId)).thenReturn(Optional.of(doctorId));
        when(assignments.countDoctorConflicts(any(), any(), any(), any())).thenReturn(0L);
        when(assignments.countVisitActiveCare(any(), any())).thenReturn(0L);
        when(appointments.checkVisitReservation(any())).thenReturn(
                new CheckVisitReservationCapacityService.CapacityDecision(true, null, null));
    }

    @Test
    void startsWalkInWithConfiguredDurationAfterQueueAdmissionWithoutRoomOrCapacityChecks() {
        when(assignments.findVisitForUpdate(visitId)).thenReturn(java.util.Collections.singletonList(visitRow("WALK_IN", null)));

        var created = service.startWalkIn(new StartWalkInCareStepCommand(visitId, doctorAccountId,
                AccountRole.DOCTOR, "CONSULTATION", "corr-t031"));

        assertEquals(doctorId, created.doctorProfileId());
        assertEquals(NOW.plusSeconds(1800), created.expectedEnd());
        assertEquals("IN_PROGRESS", created.status());
        assertNull(created.roomId());
        verify(queueExit).exit(new ExitWalkInReceptionQueueCommand(visitId, doctorAccountId,
                AccountRole.DOCTOR, "CARE_STARTED", NOW, "corr-t031"));
        var order = inOrder(guard, assignments, examQueue, queueExit, audits);
        order.verify(guard).acquire();
        order.verify(assignments).findVisitForUpdate(visitId);
        order.verify(examQueue).startExamination(visitId, doctorId, NOW);
        order.verify(queueExit).exit(any(ExitWalkInReceptionQueueCommand.class));
        order.verify(assignments).saveAndFlush(any(VisitCareAssignmentJpaEntity.class));
        order.verify(audits).careAssignment(eq(visitId), eq(created.id()), eq(doctorAccountId), eq("STARTED"),
                eq("CONSULTATION"), eq(null), eq(created.expectedEnd()),
                eq(NOW), eq("corr-t031"));
        verify(appointments, never()).checkVisitReservation(any());
        verify(rooms, never()).prepare(any(), any(), any(), any());
        verify(rooms, never()).reserve(any(), any(), any(), any(), any(), any());
    }

    @Test
    void unconfiguredStepStartsWithDefaultThirtyMinutesInsteadOfFailing() {
        properties.setCareStepDurationMinutes(java.util.Map.of());
        when(assignments.findVisitForUpdate(visitId)).thenReturn(java.util.Collections.singletonList(visitRow("WALK_IN", null)));

        var created = service.startWalkIn(new StartWalkInCareStepCommand(visitId, doctorAccountId,
                AccountRole.DOCTOR, "CONSULTATION", "corr-t031"));

        assertEquals(NOW.plusSeconds(1800), created.expectedEnd());
        verify(examQueue).startExamination(visitId, doctorId, NOW);
        verify(assignments).saveAndFlush(any(VisitCareAssignmentJpaEntity.class));
    }

    @Test
    void queueConflictStopsStartBeforeAnyCareWriteOrReceptionExit() {
        when(assignments.findVisitForUpdate(visitId)).thenReturn(java.util.Collections.singletonList(visitRow("WALK_IN", null)));
        doThrow(new VisitOperationException("VISIT_EXAM_STATE_CONFLICT"))
                .when(examQueue).startExamination(visitId, doctorId, NOW);

        var failure = assertThrows(VisitOperationException.class, () -> service.startWalkIn(
                new StartWalkInCareStepCommand(visitId, doctorAccountId, AccountRole.DOCTOR,
                        "CONSULTATION", "corr-t031")));

        assertEquals("VISIT_EXAM_STATE_CONFLICT", failure.code());
        verify(assignments, never()).saveAndFlush(any());
        verifyNoInteractions(queueExit, audits, appointments);
    }

    @Test
    void extendsScheduledCareUsingOnlyNewFutureIntervalAndPreservesAppointmentLink() {
        Instant startsAt = NOW.minusSeconds(900);
        Instant oldEnd = NOW.plusSeconds(600);
        when(assignments.findVisitForUpdate(visitId)).thenReturn(java.util.Collections.singletonList(visitRow("SCHEDULED", appointmentId)));
        when(appointments.checkVisitReservation(any())).thenReturn(
                new CheckVisitReservationCapacityService.CapacityDecision(true, null, appointmentId));
        when(assignments.findAssignmentForUpdate(assignmentId, visitId)).thenReturn(java.util.Collections.singletonList(new Object[]{assignmentId, visitId, doctorId, Timestamp.from(startsAt), Timestamp.from(oldEnd), "IN_PROGRESS", "SCHEDULED_APPOINTMENT", 30, null}));
        when(assignments.extend(eq(assignmentId), eq(visitId), any(), eq(45))).thenReturn(1);

        var updated = service.extend(new ExtendVisitCareAssignmentCommand(visitId, assignmentId,
                doctorAccountId, AccountRole.DOCTOR, "RESULT_REVIEW", "corr-t031"));

        assertEquals(oldEnd.plusSeconds(900), updated.expectedEnd());
        verify(assignments).countDoctorConflicts(eq(doctorId), eq(Timestamp.from(oldEnd)),
                eq(Timestamp.from(updated.expectedEnd())), eq(assignmentId));
        verify(appointments).checkVisitReservation(argThat(arg -> {
            var reservation = (CheckVisitReservationCapacityService.VisitReservation) arg;
            return reservation.linkedAppointmentId().equals(appointmentId)
                    && reservation.startInclusive().equals(oldEnd)
                    && reservation.endExclusive().equals(updated.expectedEnd());
        }));
        verify(assignments).extend(assignmentId, visitId, Timestamp.from(updated.expectedEnd()), 45);
        verify(audits).careAssignment(visitId, assignmentId, doctorAccountId, "EXTENDED", "RESULT_REVIEW",
                oldEnd, updated.expectedEnd(), NOW, "corr-t031");
    }

    @Test
    void completesWalkInWithServerActualEndWithoutClosingVisit() {
        Instant startsAt = NOW.minusSeconds(600);
        Instant expectedEnd = NOW.plusSeconds(1200);
        when(assignments.findVisitForUpdate(visitId)).thenReturn(java.util.Collections.singletonList(visitRow("WALK_IN", null)));
        when(assignments.findAssignmentForUpdate(assignmentId, visitId)).thenReturn(java.util.Collections.singletonList(new Object[]{assignmentId, visitId, doctorId, Timestamp.from(startsAt), Timestamp.from(expectedEnd), "IN_PROGRESS", "CONSULTATION", 30, null}));
        when(assignments.complete(eq(assignmentId), eq(visitId), eq(doctorId), any())).thenReturn(1);

        var completed = service.completeWalkIn(new CompleteWalkInCareStepCommand(visitId, assignmentId,
                doctorAccountId, AccountRole.DOCTOR, "corr-t031"));

        assertEquals("COMPLETED", completed.status());
        assertEquals(NOW, completed.actualEndedAt());
        assertEquals(expectedEnd, completed.expectedEnd());
        verify(assignments).complete(assignmentId, visitId, doctorId, Timestamp.from(NOW));
        verify(rooms).complete(visitId, assignmentId, doctorAccountId, "corr-t031", NOW);
    }

    /** Walk-in đã giữ slot 21:30 nhưng được gọi lúc 21:08 (người trước vắng): vẫn bắt đầu được, thứ tự do hàng chờ. */
    @Test
    void calledWalkInStartsBeforeItsReservedSlotTime() {
        stubReservedSlot(NOW.plusSeconds(1320));

        var created = service.startWalkIn(new StartWalkInCareStepCommand(visitId, doctorAccountId,
                AccountRole.DOCTOR, "CONSULTATION", "corr-t031"));

        assertEquals("IN_PROGRESS", created.status());
        assertEquals(assignmentId, created.id());
        verify(examQueue).startExamination(visitId, doctorId, NOW);
    }

    /** Bắt đầu trễ hơn giờ slot: slot đang giữ của walk-in kế tiếp không được tính là trùng lịch bác sĩ. */
    @Test
    void lateWalkInStartIgnoresNextWalkInSlotOfSameDoctor() {
        stubReservedSlot(NOW.minusSeconds(240));
        when(assignments.countDoctorConflicts(any(), any(), any(), any())).thenReturn(1L);

        var created = service.startWalkIn(new StartWalkInCareStepCommand(visitId, doctorAccountId,
                AccountRole.DOCTOR, "CONSULTATION", "corr-t031"));

        assertEquals("IN_PROGRESS", created.status());
        verify(examQueue).startExamination(visitId, doctorId, NOW);
    }

    private void stubReservedSlot(Instant slotStart) {
        when(assignments.findVisitForUpdate(visitId)).thenReturn(java.util.Collections.singletonList(visitRow("WALK_IN", null)));
        when(assignments.findFirstByVisitIdAndStatusOrderByAssignedAtDescIdDesc(visitId, "RESERVED"))
                .thenReturn(Optional.of(VisitCareAssignmentJpaEntity.reservedWalkInSlot(assignmentId, visitId, doctorId,
                        25, slotStart, slotStart.plusSeconds(1500), NOW.minusSeconds(3600))));
        when(assignments.startReservedWalkInSlot(eq(assignmentId), eq(visitId), eq(doctorId), any(), any(),
                eq("CONSULTATION"), eq(30))).thenReturn(1);
    }

    @Test
    void nonDoctorIsRejectedBeforeAnyWrite() {
        var failure = assertThrows(VisitOperationException.class, () -> service.startWalkIn(
                new StartWalkInCareStepCommand(visitId, doctorAccountId, AccountRole.RECEPTIONIST,
                        "CONSULTATION", "corr-t031")));

        assertEquals("ACCESS_DENIED", failure.code());
        verifyNoInteractions(guard, doctors, appointments, assignments, audits, examQueue);
    }

    private Object[] visitRow(String source, UUID linkedAppointmentId) {
        return new Object[]{visitId, patientId, source, linkedAppointmentId, "OPEN"};
    }
}
