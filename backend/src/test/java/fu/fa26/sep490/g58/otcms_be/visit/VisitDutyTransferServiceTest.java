package fu.fa26.sep490.g58.otcms_be.visit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;

import fu.fa26.sep490.g58.otcms_be.visit.exception.VisitOperationException;
import fu.fa26.sep490.g58.otcms_be.visit.model.ExamQueueEntry;
import fu.fa26.sep490.g58.otcms_be.visit.model.VisitExamStatus;
import fu.fa26.sep490.g58.otcms_be.visit.model.entity.ClinicVisitJpaEntity;
import fu.fa26.sep490.g58.otcms_be.visit.repository.ClinicVisitJpaRepository;
import fu.fa26.sep490.g58.otcms_be.visit.repository.VisitCareAssignmentRepository;
import fu.fa26.sep490.g58.otcms_be.visit.repository.VisitRoomJpaRepository;
import fu.fa26.sep490.g58.otcms_be.visit.repository.QueueRoomRepository;
import fu.fa26.sep490.g58.otcms_be.visit.repository.VisitExamQueueJpaRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import fu.fa26.sep490.g58.otcms_be.visit.model.entity.VisitRoomJpaEntity;
import fu.fa26.sep490.g58.otcms_be.visit.model.entity.QueueEntryJpaEntity;
import fu.fa26.sep490.g58.otcms_be.visit.service.VisitDutyTransferService.Disposition;
import fu.fa26.sep490.g58.otcms_be.visit.service.VisitExamQueueService;
import fu.fa26.sep490.g58.otcms_be.visit.service.impl.VisitDutyTransferServiceImpl;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class VisitDutyTransferServiceTest {
    private final ClinicVisitJpaRepository visits = mock(ClinicVisitJpaRepository.class);
    private final VisitCareAssignmentRepository assignments = mock(VisitCareAssignmentRepository.class);
    private final VisitExamQueueService queue = mock(VisitExamQueueService.class);
    private final VisitDutyTransferServiceImpl service = new VisitDutyTransferServiceImpl(visits, assignments, queue);
    private final UUID appointment = UUID.randomUUID();
    private final UUID visitId = UUID.randomUUID();
    private final UUID source = UUID.randomUUID();
    private final UUID target = UUID.randomUUID();
    private final UUID room = UUID.randomUUID();

    @Test
    void waitingVisitTransfersQueueAndRetainsVisit() {
        givenVisit(VisitExamStatus.WAITING);
        assertEquals(Disposition.WAITING, service.inspect(appointment, source).disposition());
        service.transferWaiting(appointment, source, target, room);
        verify(queue).transferWaitingForDuty(visitId, source, target, room);
    }

    @Test
    void calledAndInProgressVisitsStayWithOriginalDoctor() {
        for (var status : List.of(VisitExamStatus.CALLED, VisitExamStatus.ABSENT,
                VisitExamStatus.IN_EXAMINATION, VisitExamStatus.AWAITING_CONCLUSION)) {
            givenVisit(status);
            assertEquals(Disposition.CONTINUE, service.inspect(appointment, source).disposition());
            assertThrows(VisitOperationException.class, () -> service.transferWaiting(appointment, source, target, room));
        }
        verify(queue, never()).transferWaitingForDuty(any(), any(), any(), any());
    }

    @Test
    void missingQueueCannotBeMoved() {
        givenVisit(VisitExamStatus.WAITING);
        when(queue.find(visitId)).thenReturn(Optional.empty());
        assertEquals(Disposition.BLOCKED, service.inspect(appointment, source).disposition());
    }

    @Test
    void returnedPatientAlreadyCalledStaysWithOriginalDoctor() {
        givenVisit(VisitExamStatus.WAITING);
        when(queue.hasBeenCalledOrStarted(visitId)).thenReturn(true);
        assertEquals(Disposition.CONTINUE, service.inspect(appointment, source).disposition());
    }

    @Test
    void roomUseIncludesCalledPatientAndLocksBeforeQueues() {
        var rooms = mock(VisitRoomJpaRepository.class);
        var rows = mock(QueueRoomRepository.class);
        var lockedService = new VisitDutyTransferServiceImpl(visits, assignments, queue, rooms, rows);
        var occupied = mock(QueueEntryJpaEntity.class);
        when(occupied.getStatus()).thenReturn("CALLED");
        when(rooms.findByIdForUpdate(room)).thenReturn(Optional.of(mock(VisitRoomJpaEntity.class)));
        when(rows.lockRoom(room, "EXAM")).thenReturn(List.of(occupied));
        when(rows.lockRoom(room, "RESULT_REVIEW")).thenReturn(List.of());
        assertEquals(true, lockedService.lockAndHasActiveRoomUse(room));
        var order = inOrder(rooms, rows);
        order.verify(rooms).findByIdForUpdate(room);
        order.verify(rows).lockRoom(room, "EXAM");
        order.verify(rows).lockRoom(room, "RESULT_REVIEW");
    }

    @Test
    void ongoingCalledVisitsAppearForCurrentTransferEvenAfterScheduledEnd() {
        Instant now = Instant.parse("2026-12-04T02:35:00Z");
        var rows = mock(VisitExamQueueJpaRepository.class);
        var row = mock(VisitExamQueueJpaRepository.OngoingDutyVisit.class);
        when(row.getVisitId()).thenReturn(visitId);
        when(row.getAppointmentId()).thenReturn(appointment);
        when(row.getStartsAt()).thenReturn(now.minusSeconds(3600));
        when(rows.findOngoingDutyVisits(source, now.plusSeconds(1800))).thenReturn(List.of(row));
        var current = new VisitDutyTransferServiceImpl(visits, assignments, queue, null, null, rows,
                Clock.fixed(now, ZoneOffset.UTC));
        var result = current.findOngoingCalledVisits(source, now, now.plusSeconds(1800));
        assertEquals(appointment, result.getFirst().appointmentId());
        assertEquals(now.minusSeconds(3600), result.getFirst().startsAt());
        assertEquals(List.of(), current.findOngoingCalledVisits(source, now.plusSeconds(60), now.plusSeconds(1800)));
    }

    private void givenVisit(VisitExamStatus status) {
        var visit = mock(ClinicVisitJpaEntity.class);
        when(visit.getId()).thenReturn(visitId);
        when(visit.getStatus()).thenReturn("OPEN");
        when(visits.findByOriginatingAppointmentId(appointment)).thenReturn(List.of(visit));
        when(queue.find(visitId)).thenReturn(Optional.of(new ExamQueueEntry(visitId, source, room, null,
                1, status, null, null, null, null, null)));
    }
}
