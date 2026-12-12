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
import fu.fa26.sep490.g58.otcms_be.billing.exception.BillingException;
import fu.fa26.sep490.g58.otcms_be.billing.service.BillingRefundService;
import fu.fa26.sep490.g58.otcms_be.billing.service.RefundBankVerificationService;
import fu.fa26.sep490.g58.otcms_be.common.audit.AuditEntry;
import fu.fa26.sep490.g58.otcms_be.common.audit.AuditLogWriter;
import org.mockito.ArgumentCaptor;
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

        UUID adminId = UUID.randomUUID();
        AuditLogWriter audit = mock(AuditLogWriter.class);
        service.setAuditLogWriter(audit);
        when(entity.getId()).thenReturn(appointmentId);

        service.scheduleRefundForUnavailability(appointmentId, refundTime, "Không có bác sĩ thay thế", adminId);

        verify(entity).setStatus("CANCELLED");
        verify(entity).setUnavailabilityRequestId(null);
        verify(appointmentRepository).save(entity);
        verify(billingRefund).refundAppointmentFee(appointmentId, "Không có bác sĩ thay thế", startTime,
                new BillingRefundService.CounterRefund(LocalDate.parse("2026-12-14")));
        verify(notifications).publishToPatient(eq(patientProfileId), any());
        ArgumentCaptor<AuditEntry> entry = ArgumentCaptor.forClass(AuditEntry.class);
        verify(audit).record(entry.capture());
        assertCancellationAudited(entry.getValue(), appointmentId, adminId, "ADMIN", "Nhận tại phòng khám ngày 2026-12-14");
    }

    private static void assertCancellationAudited(AuditEntry entry, UUID appointmentId, UUID actor, String actorType,
            String reasonPart) {
        assertEquals("CANCELLED", entry.action());
        assertEquals(appointmentId, entry.entityId());
        assertEquals(actor, entry.actorAccountId());
        assertEquals(actorType, entry.actorType());
        assertEquals("CONFIRMED", ((java.util.Map<?, ?>) entry.beforeState()).get("status"));
        assertEquals("CANCELLED", ((java.util.Map<?, ?>) entry.afterState()).get("status"));
        org.junit.jupiter.api.Assertions.assertTrue(
                String.valueOf(entry.metadata().get("reason")).contains(reasonPart), entry.metadata().toString());
    }

    @Test
    void scheduleRefundForUnavailability_saturdayOrSunday_throwsIllegalArgumentException() {
        UUID appointmentId = UUID.randomUUID();
        // Saturday 2026-12-12 09:00 Asia/Ho_Chi_Minh = 02:00Z
        Instant saturday = Instant.parse("2026-12-12T02:00:00Z");
        // Sunday 2026-12-13 09:00 Asia/Ho_Chi_Minh = 02:00Z
        Instant sunday = Instant.parse("2026-12-13T02:00:00Z");

        assertThrows(IllegalArgumentException.class,
                () -> service.scheduleRefundForUnavailability(appointmentId, saturday, "Lý do", null));
        assertThrows(IllegalArgumentException.class,
                () -> service.scheduleRefundForUnavailability(appointmentId, sunday, "Lý do", null));
    }

    @Test
    void scheduleRefundForUnavailability_nonConfirmedStatus_throwsIllegalStateException() {
        UUID appointmentId = UUID.randomUUID();
        Instant monday = Instant.parse("2026-12-14T02:00:00Z");

        AppointmentJpaEntity entity = mock(AppointmentJpaEntity.class);
        when(entity.getStatus()).thenReturn("CANCELLED");
        when(appointmentRepository.findById(appointmentId)).thenReturn(Optional.of(entity));

        assertThrows(IllegalStateException.class,
                () -> service.scheduleRefundForUnavailability(appointmentId, monday, "Lý do", null));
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
        when(entity.getId()).thenReturn(appointmentId);
        AuditLogWriter audit = mock(AuditLogWriter.class);
        service.setAuditLogWriter(audit);

        service.requestRefundByPatient(appointmentId, accountId, new BillingRefundService.CounterRefund(monday), null,
                "Tôi muốn hoàn tiền");

        ArgumentCaptor<AuditEntry> entry = ArgumentCaptor.forClass(AuditEntry.class);
        verify(audit).record(entry.capture());
        assertCancellationAudited(entry.getValue(), appointmentId, accountId, "PATIENT",
                "Tôi muốn hoàn tiền (Nhận tại phòng khám ngày 2026-12-14)");

        verify(entity).setStatus("CANCELLED");
        verify(entity).setUnavailabilityRequestId(null);
        verify(entity).setRefundEligible(false);
        verify(appointmentRepository).save(entity);
        verify(billingRefund).refundAppointmentFee(
                appointmentId,
                "Tôi muốn hoàn tiền (Hẹn đến nhận tiền ngày 2026-12-14)",
                startTime, new BillingRefundService.CounterRefund(monday));
        verify(notifications).publishToPatient(eq(patientProfileId), any());
    }

    @Test
    void requestRefundByPatient_pickupTodayOrWeekend_isRejectedBeforeAnyChange() {
        UUID appointmentId = UUID.randomUUID();
        UUID accountId = UUID.randomUUID();

        for (LocalDate day : List.of(LocalDate.of(2026, 12, 9), LocalDate.of(2026, 12, 10),
                LocalDate.of(2026, 12, 12), LocalDate.of(2026, 12, 13))) {
            assertThrows(IllegalArgumentException.class, () -> service.requestRefundByPatient(appointmentId, accountId,
                    new BillingRefundService.CounterRefund(day), null, null));
        }
        verify(appointmentRepository, never()).findById(any());
    }

    @Test
    void requestRefundByPatient_bankTransfer_checksTheCodeThenRecordsTheNormalizedAccount() {
        UUID appointmentId = UUID.randomUUID();
        UUID accountId = UUID.randomUUID();
        UUID patientProfileId = UUID.randomUUID();
        Instant startTime = Instant.parse("2026-12-11T01:20:00Z");
        AppointmentJpaEntity entity = refundable(appointmentId, patientProfileId, startTime);
        RefundBankVerificationService verification = mock(RefundBankVerificationService.class);
        service.setRefundBankVerification(verification);

        service.requestRefundByPatient(appointmentId, accountId,
                new BillingRefundService.BankTransferRefund("970436", "0123 456 789", "  nguyễn   văn đức "), "123456", null);

        var order = inOrder(verification, entity, billingRefund);
        order.verify(verification).consume(accountId, "123456");
        order.verify(entity).setStatus("CANCELLED");
        order.verify(billingRefund).refundAppointmentFee(appointmentId, "Bệnh nhân chọn hoàn tiền (Nhận bằng chuyển khoản)",
                startTime, new BillingRefundService.BankTransferRefund("970436", "0123456789", "NGUYEN VAN DUC"));
        verify(notifications).publishToPatient(eq(patientProfileId), any());
    }

    @Test
    void requestRefundByPatient_wrongCode_changesNothing() {
        UUID appointmentId = UUID.randomUUID();
        UUID accountId = UUID.randomUUID();
        AppointmentJpaEntity entity = refundable(appointmentId, UUID.randomUUID(), Instant.parse("2026-12-11T01:20:00Z"));
        RefundBankVerificationService verification = mock(RefundBankVerificationService.class);
        org.mockito.Mockito.doThrow(new BillingException("REFUND_OTP_INVALID")).when(verification).consume(accountId, "000000");
        service.setRefundBankVerification(verification);

        assertEquals("REFUND_OTP_INVALID", assertThrows(BillingException.class, () -> service.requestRefundByPatient(
                appointmentId, accountId, new BillingRefundService.BankTransferRefund("970436", "0123456789", "AN"),
                "000000", null)).code());

        verify(entity, never()).setStatus(any());
        verify(billingRefund, never()).refundAppointmentFee(any(), any(), any(), any());
    }

    @Test
    void requestRefundByPatient_badBankDetails_areRejectedBeforeTheCodeIsUsed() {
        UUID appointmentId = UUID.randomUUID();
        UUID accountId = UUID.randomUUID();
        RefundBankVerificationService verification = mock(RefundBankVerificationService.class);
        service.setRefundBankVerification(verification);

        for (var bank : List.of(new BillingRefundService.BankTransferRefund("999999", "0123456789", "AN"),
                new BillingRefundService.BankTransferRefund("970436", "12345", "AN"),
                new BillingRefundService.BankTransferRefund("970436", "12ab3456", "AN"),
                new BillingRefundService.BankTransferRefund("970436", "0123456789", "AN 2"))) {
            assertThrows(IllegalArgumentException.class,
                    () -> service.requestRefundByPatient(appointmentId, accountId, bank, "123456", null));
        }
        verify(verification, never()).consume(any(), any());
    }

    private AppointmentJpaEntity refundable(UUID appointmentId, UUID patientProfileId, Instant startTime) {
        AppointmentJpaEntity entity = mock(AppointmentJpaEntity.class);
        when(entity.getStatus()).thenReturn("CONFIRMED");
        when(entity.isRefundEligible()).thenReturn(true);
        when(entity.getStartTime()).thenReturn(startTime);
        when(entity.getPatientProfileId()).thenReturn(patientProfileId);
        when(appointmentRepository.findById(appointmentId)).thenReturn(Optional.of(entity));
        return entity;
    }
}
