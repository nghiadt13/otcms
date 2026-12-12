package fu.fa26.sep490.g58.otcms_be.visit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalFollowUpEvidenceQueryService;
import fu.fa26.sep490.g58.otcms_be.staff.service.DoctorProfileIdentityQueryService;
import fu.fa26.sep490.g58.otcms_be.visit.exception.VisitWorkflowException;
import fu.fa26.sep490.g58.otcms_be.visit.repository.ClinicVisitJpaRepository;
import fu.fa26.sep490.g58.otcms_be.visit.repository.VisitRoomJpaRepository;
import fu.fa26.sep490.g58.otcms_be.visit.repository.VisitWorkflowRepository;
import fu.fa26.sep490.g58.otcms_be.visit.service.VisitExamQueueService;
import fu.fa26.sep490.g58.otcms_be.visit.service.VisitScheduledCareService.ScheduledCareCommand;
import fu.fa26.sep490.g58.otcms_be.visit.service.WalkInVisitLifecycleService;
import fu.fa26.sep490.g58.otcms_be.visit.service.impl.VisitAuditRecorder;
import fu.fa26.sep490.g58.otcms_be.visit.service.impl.VisitWorkflowServiceImpl;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class VisitWorkflowRescheduleCancelTest {
    private final UUID appointmentId = UUID.randomUUID();
    private final UUID visitId = UUID.randomUUID();
    private final UUID patientId = UUID.randomUUID();
    private final Instant now = Instant.parse("2026-10-14T05:00:00Z");
    private final VisitWorkflowRepository repository = mock(VisitWorkflowRepository.class);
    private final VisitExamQueueService examQueue = mock(VisitExamQueueService.class);
    private final VisitWorkflowServiceImpl visits = new VisitWorkflowServiceImpl(repository,
            mock(ClinicVisitJpaRepository.class), Clock.fixed(now, ZoneOffset.UTC), mock(WalkInVisitLifecycleService.class),
            mock(ClinicalFollowUpEvidenceQueryService.class), examQueue, mock(DoctorProfileIdentityQueryService.class),
            mock(VisitRoomJpaRepository.class), mock(VisitAuditRecorder.class));

    @Test
    void openWaitingVisitIsClosedAndLeavesTheQueue() {
        when(repository.lockScheduledVisit(visitId, appointmentId, patientId)).thenReturn(true);
        when(repository.closeReschedulableVisit(any())).thenReturn(true);

        visits.cancelVisitForReschedule(command());

        verify(repository).releaseActiveOrReservedCare(visitId, now);
        verify(examQueue).cancel(visitId, now);
    }

    @Test
    void visitAlreadyClosedByAnEarlierFailedRescheduleLetsTheRetryGoOn() {
        when(repository.lockScheduledVisit(visitId, appointmentId, patientId)).thenReturn(false);
        when(repository.isClosedUnexaminedScheduledVisit(visitId, appointmentId, patientId)).thenReturn(true);

        visits.cancelVisitForReschedule(command());

        verify(repository, never()).closeReschedulableVisit(any());
        verifyNoInteractions(examQueue);
    }

    @Test
    void visitNotLinkedOrAlreadyExaminedIsRejected() {
        when(repository.lockScheduledVisit(visitId, appointmentId, patientId)).thenReturn(false);
        when(repository.isClosedUnexaminedScheduledVisit(visitId, appointmentId, patientId)).thenReturn(false);

        assertEquals("VISIT_LINK_CONFLICT", assertThrows(VisitWorkflowException.class,
                () -> visits.cancelVisitForReschedule(command())).code());
        verifyNoInteractions(examQueue);
    }

    private ScheduledCareCommand command() {
        return new ScheduledCareCommand(appointmentId, visitId, patientId, UUID.randomUUID(),
                now.plusSeconds(1800), now, UUID.randomUUID(), 30, "reschedule-test");
    }
}
