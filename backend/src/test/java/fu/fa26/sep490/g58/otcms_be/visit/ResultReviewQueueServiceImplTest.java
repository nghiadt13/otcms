package fu.fa26.sep490.g58.otcms_be.visit;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

import fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalOrderingService;
import fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalServiceOrderQueueService;
import fu.fa26.sep490.g58.otcms_be.config.AppointmentBookingProperties;
import fu.fa26.sep490.g58.otcms_be.notification.service.NotificationPublisher;
import fu.fa26.sep490.g58.otcms_be.patient.service.PatientClinicalIdentityQueryService;
import fu.fa26.sep490.g58.otcms_be.visit.model.entity.ClinicVisitJpaEntity;
import fu.fa26.sep490.g58.otcms_be.visit.model.entity.QueueEntryJpaEntity;
import fu.fa26.sep490.g58.otcms_be.visit.model.entity.VisitRoomJpaEntity;
import fu.fa26.sep490.g58.otcms_be.visit.repository.ClinicVisitJpaRepository;
import fu.fa26.sep490.g58.otcms_be.visit.repository.ServiceQueueRepository;
import fu.fa26.sep490.g58.otcms_be.visit.repository.VisitRoomJpaRepository;
import fu.fa26.sep490.g58.otcms_be.visit.service.impl.ResultReviewQueueServiceImpl;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

/** NF-04, R4-18 and CF-08: the review entry reuses the exam number, and open entries close when a new round is ordered. */
class ResultReviewQueueServiceImplTest {
    private static final Instant NOW = Instant.parse("2026-11-17T02:00:00Z");
    private static final LocalDate DAY = LocalDate.of(2026, 11, 17);
    private final UUID visitId = UUID.randomUUID(), patientId = UUID.randomUUID(), doctor = UUID.randomUUID();
    private final UUID room = UUID.randomUUID(), serviceOrderId = UUID.randomUUID();
    private final ClinicalServiceOrderQueueService orders = mock(ClinicalServiceOrderQueueService.class);
    private final ClinicalOrderingService ordering = mock(ClinicalOrderingService.class);
    private final ServiceQueueRepository queue = mock(ServiceQueueRepository.class);
    private final ClinicVisitJpaRepository visits = mock(ClinicVisitJpaRepository.class);
    private final VisitRoomJpaRepository rooms = mock(VisitRoomJpaRepository.class);
    private final PatientClinicalIdentityQueryService patients = mock(PatientClinicalIdentityQueryService.class);
    private final NotificationPublisher notifications = mock(NotificationPublisher.class);
    private final AppointmentBookingProperties booking = mock(AppointmentBookingProperties.class);
    private final ResultReviewQueueServiceImpl service = new ResultReviewQueueServiceImpl(orders, ordering, queue, visits,
            rooms, patients, notifications, booking, Clock.fixed(NOW, ZoneId.of("UTC")));

    @BeforeEach
    void setUp() {
        when(booking.clinicTimeZone()).thenReturn(ZoneId.of("Asia/Ho_Chi_Minh"));
        when(orders.find(serviceOrderId)).thenReturn(Optional.of(new ClinicalServiceOrderQueueService.QueueOrder(
                serviceOrderId, "SO-1", visitId, patientId, UUID.randomUUID(), "CBC", "LABORATORY", null, null,
                "Check", doctor, "RESULTS_AVAILABLE", "PAID", room, null, NOW)));
        when(ordering.isLatestRoundReadyForReview(visitId)).thenReturn(true);
        ClinicVisitJpaEntity visit = mock(ClinicVisitJpaEntity.class);
        when(visit.getId()).thenReturn(visitId);
        when(visit.getStatus()).thenReturn("OPEN");
        when(visit.getPatientProfileId()).thenReturn(patientId);
        when(visits.findByIdForUpdate(visitId)).thenReturn(Optional.of(visit));
        VisitRoomJpaEntity doctorRoom = mock(VisitRoomJpaEntity.class);
        when(doctorRoom.getId()).thenReturn(room);
        when(rooms.findByIdForUpdate(room)).thenReturn(Optional.of(doctorRoom));
    }

    @Test
    void resultReviewEntryReusesThePatientsExamNumberInsteadOfANewOne() {
        QueueEntryJpaEntity exam = QueueEntryJpaEntity.waiting(visitId, doctor, room, null, DAY, 83, NOW);
        when(queue.findExamByVisit(visitId)).thenReturn(Optional.of(exam));

        service.onOrderResultAvailable(serviceOrderId);

        ArgumentCaptor<QueueEntryJpaEntity> saved = ArgumentCaptor.forClass(QueueEntryJpaEntity.class);
        verify(queue).save(saved.capture());
        assertEquals("RESULT_REVIEW", saved.getValue().getStage());
        assertEquals("WAITING", saved.getValue().getStatus());
        assertEquals(83, saved.getValue().getQueueNumber().intValue());
        assertEquals(room, saved.getValue().getRoomId());
        verify(queue, never()).maxNumber(any(), any(), any());
        verify(notifications).publishToPatient(eq(patientId), any());
    }

    @Test
    void closeOpenReviewForVisitCompletesEveryOpenEntryOfTheVisit() {
        QueueEntryJpaEntity waiting = QueueEntryJpaEntity.resultReview(visitId, doctor, room, DAY, 83, NOW);
        QueueEntryJpaEntity called = QueueEntryJpaEntity.resultReview(visitId, doctor, room, DAY, 84, NOW);
        called.call(NOW);
        QueueEntryJpaEntity absent = QueueEntryJpaEntity.resultReview(visitId, doctor, room, DAY, 85, NOW);
        absent.markAbsent(NOW);
        when(queue.findOpenResultReviewByVisit(visitId, ServiceQueueRepository.OPEN))
                .thenReturn(List.of(waiting, called, absent));

        service.closeOpenReviewForVisit(visitId);

        for (QueueEntryJpaEntity entry : List.of(waiting, called, absent)) {
            assertEquals("COMPLETED", entry.getStatus());
            assertEquals(NOW, entry.getFinishedAt());
        }
    }

    @Test
    void closeOpenReviewForVisitLeavesNothingWhenNoReviewIsOpen() {
        service.closeOpenReviewForVisit(visitId);
        verify(queue).findOpenResultReviewByVisit(visitId, ServiceQueueRepository.OPEN);
        verify(queue, never()).save(any());
    }
}
