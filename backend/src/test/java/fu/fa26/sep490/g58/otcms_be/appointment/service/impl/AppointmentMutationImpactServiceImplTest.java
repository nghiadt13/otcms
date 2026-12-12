package fu.fa26.sep490.g58.otcms_be.appointment.service.impl;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import fu.fa26.sep490.g58.otcms_be.appointment.model.entity.AppointmentJpaEntity;
import fu.fa26.sep490.g58.otcms_be.appointment.repository.AppointmentJpaRepository;
import fu.fa26.sep490.g58.otcms_be.appointment.repository.AppointmentOccupancyRepository;
import fu.fa26.sep490.g58.otcms_be.billing.service.BillingRefundService;
import fu.fa26.sep490.g58.otcms_be.notification.service.NotificationPublisher;
import fu.fa26.sep490.g58.otcms_be.visit.service.VisitMutationImpactService;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class AppointmentMutationImpactServiceImplTest {
    private AppointmentOccupancyRepository occupancy;
    private AppointmentJpaRepository appointmentRepository;
    private NotificationPublisher notifications;
    private BillingRefundService billingRefund;
    private Clock clock;
    private AppointmentMutationImpactServiceImpl service;

    @BeforeEach
    void setUp() {
        occupancy = mock(AppointmentOccupancyRepository.class);
        appointmentRepository = mock(AppointmentJpaRepository.class);
        notifications = mock(NotificationPublisher.class);
        billingRefund = mock(BillingRefundService.class);
        // 2026-12-10T10:00:00Z (Thursday)
        clock = Clock.fixed(Instant.parse("2026-12-10T10:00:00Z"), ZoneOffset.UTC);
        service = new AppointmentMutationImpactServiceImpl(
                occupancy, appointmentRepository, notifications, billingRefund, clock);
    }

    @Test
    void markImpactedByUnavailability_setsRequestIdAndPublishesNotification() {
        UUID appointmentId = UUID.randomUUID();
        UUID requestId = UUID.randomUUID();
        UUID patientProfileId = UUID.randomUUID();
        AppointmentJpaEntity entity = mock(AppointmentJpaEntity.class);
        when(entity.getId()).thenReturn(appointmentId);
        when(entity.getStartTime()).thenReturn(Instant.parse("2026-12-11T01:20:00Z"));
        when(entity.getPatientProfileId()).thenReturn(patientProfileId);
        when(appointmentRepository.findAllById(List.of(appointmentId))).thenReturn(List.of(entity));

        service.markImpactedByUnavailability(List.of(appointmentId), requestId, "BS. Trần Minh Khang");

        verify(entity).setUnavailabilityRequestId(requestId);
        verify(notifications).publishToPatient(eq(patientProfileId), any());
        verify(appointmentRepository).saveAll(List.of(entity));
    }

    @Test
    void absenceAffectsCheckedInPatientStillWaitingAfterTheirSlot() {
        UUID doctorId = UUID.randomUUID();
        UUID waitingId = UUID.randomUUID();
        // Clock 2026-12-10T10:00Z = 17:00 in the clinic; absence 17:15-17:30, the patient's slot was 16:30-16:55.
        Instant from = Instant.parse("2026-12-10T10:15:00Z");
        Instant to = Instant.parse("2026-12-10T10:30:00Z");
        Instant clinicDayStart = Instant.parse("2026-12-09T17:00:00Z");
        Object[] waiting = {waitingId, Instant.parse("2026-12-10T09:30:00Z"), Instant.parse("2026-12-10T09:55:00Z"),
                "CHECKED_IN", "Nguyễn Xuân Anh", "Khám chuyên khoa"};
        when(occupancy.findProtectedBookingIntervalsOverlapping(doctorId, from, to, clock.instant()))
                .thenReturn(List.of());
        when(occupancy.findCheckedInWaitingFrom(doctorId, clinicDayStart, to)).thenReturn(List.<Object[]>of(waiting));

        var intervals = service.findProtectedBookingIntervals(doctorId, from, to);

        assertEquals(1, intervals.size());
        assertEquals(waitingId, intervals.getFirst().appointmentId());
        assertEquals("CHECKED_IN", intervals.getFirst().status());
    }

    @Test
    void absenceThatAlreadyEndedDoesNotPullInWaitingPatients() {
        UUID doctorId = UUID.randomUUID();
        Instant from = Instant.parse("2026-12-10T08:00:00Z");
        Instant to = Instant.parse("2026-12-10T09:00:00Z");
        when(occupancy.findProtectedBookingIntervalsOverlapping(doctorId, from, to, clock.instant()))
                .thenReturn(List.of());

        assertEquals(0, service.findProtectedBookingIntervals(doctorId, from, to).size());
        verify(occupancy, never()).findCheckedInWaitingFrom(any(), any(), any());
    }

    @Test
    void scheduleRefundForUnavailability_validWeekday_cancelsAndCreatesRefundAndNotifies() {
        UUID appointmentId = UUID.randomUUID();
        UUID patientProfileId = UUID.randomUUID();
        Instant startTime = Instant.parse("2026-12-11T01:20:00Z");
        // Monday 2026-12-14 09:00 Asia/Ho_Chi_Minh = 02:00Z
        Instant refundTime = Instant.parse("2026-12-14T02:00:00Z");

        AppointmentJpaEntity entity = mock(AppointmentJpaEntity.class);
        when(entity.getStatus()).thenReturn("CONFIRMED");
        when(entity.getStartTime()).thenReturn(startTime);
        when(entity.getPatientProfileId()).thenReturn(patientProfileId);
        when(appointmentRepository.findById(appointmentId)).thenReturn(Optional.of(entity));

        service.scheduleRefundForUnavailability(appointmentId, refundTime, "Không có bác sĩ thay thế");

        verify(entity).setStatus("CANCELLED");
        verify(entity).setUnavailabilityRequestId(null);
        verify(appointmentRepository).save(entity);
        verify(billingRefund).refundAppointmentFee(appointmentId, "Không có bác sĩ thay thế", startTime);
        verify(notifications).publishToPatient(eq(patientProfileId), any());
    }

    @Test
    void scheduleRefundForUnavailability_saturdayOrSunday_throwsIllegalArgumentException() {
        UUID appointmentId = UUID.randomUUID();
        // Saturday 2026-12-12 09:00 Asia/Ho_Chi_Minh = 02:00Z
        Instant saturday = Instant.parse("2026-12-12T02:00:00Z");
        // Sunday 2026-12-13 09:00 Asia/Ho_Chi_Minh = 02:00Z
        Instant sunday = Instant.parse("2026-12-13T02:00:00Z");

        assertThrows(IllegalArgumentException.class,
                () -> service.scheduleRefundForUnavailability(appointmentId, saturday, "Lý do"));
        assertThrows(IllegalArgumentException.class,
                () -> service.scheduleRefundForUnavailability(appointmentId, sunday, "Lý do"));
    }

    @Test
    void scheduleRefundForUnavailability_nonConfirmedStatus_throwsIllegalStateException() {
        UUID appointmentId = UUID.randomUUID();
        Instant monday = Instant.parse("2026-12-14T02:00:00Z");

        AppointmentJpaEntity entity = mock(AppointmentJpaEntity.class);
        when(entity.getStatus()).thenReturn("CANCELLED");
        when(appointmentRepository.findById(appointmentId)).thenReturn(Optional.of(entity));

        assertThrows(IllegalStateException.class,
                () -> service.scheduleRefundForUnavailability(appointmentId, monday, "Lý do"));
    }

    @Test
    void enableRefundForUnavailability_setsRefundEligibleAndNotifiesPatient() {
        UUID appointmentId = UUID.randomUUID();
        UUID patientProfileId = UUID.randomUUID();
        Instant startTime = Instant.parse("2026-12-11T01:20:00Z");

        AppointmentJpaEntity entity = mock(AppointmentJpaEntity.class);
        when(entity.getStatus()).thenReturn("CONFIRMED");
        when(entity.getStartTime()).thenReturn(startTime);
        when(entity.getPatientProfileId()).thenReturn(patientProfileId);
        when(appointmentRepository.findById(appointmentId)).thenReturn(Optional.of(entity));

        service.enableRefundForUnavailability(appointmentId);

        verify(entity).setRefundEligible(true);
        verify(appointmentRepository).save(entity);
        verify(notifications).publishToPatient(eq(patientProfileId), any());
    }

    @Test
    void enableRefundForUnavailability_checkedIn_leavesQueueThenLetsPatientChoose() {
        UUID appointmentId = UUID.randomUUID();
        UUID visitId = UUID.randomUUID();
        UUID patientProfileId = UUID.randomUUID();
        VisitMutationImpactService visitImpact = mock(VisitMutationImpactService.class);
        service = new AppointmentMutationImpactServiceImpl(
                occupancy, appointmentRepository, notifications, billingRefund, null, visitImpact, clock);

        AppointmentJpaEntity entity = mock(AppointmentJpaEntity.class);
        when(entity.getStatus()).thenReturn("CHECKED_IN");
        when(entity.getVisitId()).thenReturn(visitId);
        when(entity.getStartTime()).thenReturn(Instant.parse("2026-12-10T09:30:00Z"));
        when(entity.getPatientProfileId()).thenReturn(patientProfileId);
        when(appointmentRepository.findById(appointmentId)).thenReturn(Optional.of(entity));

        service.enableRefundForUnavailability(appointmentId);

        var order = inOrder(visitImpact, entity, appointmentRepository);
        order.verify(visitImpact).cancelWaitingVisitForAppointmentCancellation(visitId, clock.instant());
        order.verify(entity).releaseCheckIn();
        order.verify(appointmentRepository).save(entity);
        verify(entity).setRefundEligible(true);
        verify(billingRefund, never()).refundAppointmentFee(any(), any(), any());
        verify(notifications).publishToPatient(eq(patientProfileId), any());
    }

    @Test
    void enableRefundForUnavailability_examAlreadyStarted_changesNothing() {
        UUID appointmentId = UUID.randomUUID();
        UUID visitId = UUID.randomUUID();
        VisitMutationImpactService visitImpact = mock(VisitMutationImpactService.class);
        service = new AppointmentMutationImpactServiceImpl(
                occupancy, appointmentRepository, notifications, billingRefund, null, visitImpact, clock);
        AppointmentJpaEntity entity = mock(AppointmentJpaEntity.class);
        when(entity.getStatus()).thenReturn("CHECKED_IN");
        when(entity.getVisitId()).thenReturn(visitId);
        when(appointmentRepository.findById(appointmentId)).thenReturn(Optional.of(entity));
        org.mockito.Mockito.doThrow(new IllegalStateException("started"))
                .when(visitImpact).cancelWaitingVisitForAppointmentCancellation(any(), any());

        assertThrows(IllegalStateException.class, () -> service.enableRefundForUnavailability(appointmentId));

        verify(entity, never()).releaseCheckIn();
        verify(appointmentRepository, never()).save(any(AppointmentJpaEntity.class));
        verify(notifications, never()).publishToPatient(any(), any());
    }

    @Test
    void requestRefundByPatient_validWeekday_cancelsAndCreatesRefund() {
        UUID appointmentId = UUID.randomUUID();
        UUID accountId = UUID.randomUUID();
        UUID patientProfileId = UUID.randomUUID();
        Instant startTime = Instant.parse("2026-12-11T01:20:00Z");
        LocalDate monday = LocalDate.of(2026, 12, 14);

        AppointmentJpaEntity entity = mock(AppointmentJpaEntity.class);
        when(entity.getStatus()).thenReturn("CONFIRMED");
        when(entity.isRefundEligible()).thenReturn(true);
        when(entity.getStartTime()).thenReturn(startTime);
        when(entity.getPatientProfileId()).thenReturn(patientProfileId);
        when(appointmentRepository.findById(appointmentId)).thenReturn(Optional.of(entity));

        service.requestRefundByPatient(appointmentId, accountId, monday, "Tôi muốn hoàn tiền");

        verify(entity).setStatus("CANCELLED");
        verify(entity).setUnavailabilityRequestId(null);
        verify(entity).setRefundEligible(false);
        verify(appointmentRepository).save(entity);
        verify(billingRefund).refundAppointmentFee(
                appointmentId,
                "Tôi muốn hoàn tiền (Hẹn đến nhận tiền ngày 2026-12-14)",
                startTime);
        verify(notifications).publishToPatient(eq(patientProfileId), any());
    }

    @Test
    void requestRefundByPatient_saturdayOrSunday_throwsIllegalArgumentException() {
        UUID appointmentId = UUID.randomUUID();
        UUID accountId = UUID.randomUUID();

        assertThrows(IllegalArgumentException.class,
                () -> service.requestRefundByPatient(appointmentId, accountId, LocalDate.of(2026, 12, 12), null));
        assertThrows(IllegalArgumentException.class,
                () -> service.requestRefundByPatient(appointmentId, accountId, LocalDate.of(2026, 12, 13), null));
    }
}
