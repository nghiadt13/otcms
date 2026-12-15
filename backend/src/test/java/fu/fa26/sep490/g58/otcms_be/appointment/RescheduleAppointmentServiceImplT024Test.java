package fu.fa26.sep490.g58.otcms_be.appointment;
import fu.fa26.sep490.g58.otcms_be.appointment.model.entity.*;
import fu.fa26.sep490.g58.otcms_be.appointment.model.*;

import fu.fa26.sep490.g58.otcms_be.appointment.model.entity.*;
import fu.fa26.sep490.g58.otcms_be.appointment.model.*;
import fu.fa26.sep490.g58.otcms_be.appointment.exception.*;

import fu.fa26.sep490.g58.otcms_be.appointment.service.*;
import fu.fa26.sep490.g58.otcms_be.appointment.repository.*;
import fu.fa26.sep490.g58.otcms_be.appointment.service.impl.*;
import fu.fa26.sep490.g58.otcms_be.appointment.model.AvailableSlot;
import fu.fa26.sep490.g58.otcms_be.appointment.model.SlotAvailabilityRequest;
import fu.fa26.sep490.g58.otcms_be.billing.service.AppointmentInvoicePaidStatusQueryService;
import fu.fa26.sep490.g58.otcms_be.config.AppointmentBookingProperties;
import fu.fa26.sep490.g58.otcms_be.common.service.CoordinationGuardService;
import fu.fa26.sep490.g58.otcms_be.patient.service.AuthorizePatientProfileService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;

import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class RescheduleAppointmentServiceImplT024Test {
    private final UUID appointmentId = UUID.randomUUID();
    private final UUID patientId = UUID.randomUUID();
    private final UUID accountId = UUID.randomUUID();
    private final UUID serviceId = UUID.randomUUID();
    private final UUID doctorId = UUID.randomUUID();
    private final Instant now = Instant.parse("2026-10-14T00:00:00Z");
    private final CoordinationGuardService guard = mock(CoordinationGuardService.class);
    private final AppointmentRescheduleRepository appointments = mock(AppointmentRescheduleRepository.class);
    private final AuthorizePatientProfileService auth = mock(AuthorizePatientProfileService.class);
    private final GenerateAvailableSlotsService slots = mock(GenerateAvailableSlotsService.class);
    private final fu.fa26.sep490.g58.otcms_be.staff.service.StaffAvailabilityProviderQueryService doctors = mock(fu.fa26.sep490.g58.otcms_be.staff.service.StaffAvailabilityProviderQueryService.class);
    private final fu.fa26.sep490.g58.otcms_be.servicecatalog.service.ServiceDoctorAssignmentQueryService assignments = mock(fu.fa26.sep490.g58.otcms_be.servicecatalog.service.ServiceDoctorAssignmentQueryService.class);
    private final AppointmentInvoicePaidStatusQueryService invoicePaidStatus = mock(AppointmentInvoicePaidStatusQueryService.class);
    private final AppointmentRescheduleCountQueryService rescheduleCounts = mock(AppointmentRescheduleCountQueryService.class);
    private RescheduleAppointmentServiceImpl handler;
    private ReschedulableAppointment current;

    @BeforeEach
    void setUp() {
        var properties = new AppointmentBookingProperties(30, 120, 30, 15, 15,
                ZoneId.of("Asia/Ho_Chi_Minh"), new AppointmentBookingProperties.PublicRateLimit(60, 60), 15, 30000L, false);
        handler = new RescheduleAppointmentServiceImpl(guard, appointments, auth, slots, properties,
                Clock.fixed(now, ZoneId.of("UTC")),
                mock(fu.fa26.sep490.g58.otcms_be.notification.service.NotificationPublisher.class),
                doctors, org.mockito.Mockito.mock(fu.fa26.sep490.g58.otcms_be.common.audit.AuditLogWriter.class), assignments,
                invoicePaidStatus, rescheduleCounts);
        when(assignments.findActiveDoctorProfileIds(serviceId)).thenReturn(List.of(doctorId));
        when(doctors.findAcceptingDoctorsInActiveDirectory()).thenReturn(List.of(new fu.fa26.sep490.g58.otcms_be.staff.service.StaffAvailabilityProviderQueryService.AvailabilityProvider(doctorId, "Doctor", true)));
        current = new ReschedulableAppointment(appointmentId, patientId, serviceId,
                doctorId, "CONFIRMED", "knee pain", now.plusSeconds(4 * 86400L), now.plusSeconds(4 * 86400L + 1800),
                30, 5, "PATIENT_ONLINE", null, null, now.minusSeconds(86400));
        when(appointments.findForUpdate(appointmentId)).thenReturn(Optional.of(current));
        when(auth.authorize(accountId, patientId)).thenReturn(new AuthorizePatientProfileService.AuthorizedPatientProfile(
                patientId, AuthorizePatientProfileService.AuthorizationScope.SELF));
        when(invoicePaidStatus.paidStatus(List.of(appointmentId))).thenReturn(Map.of(appointmentId, false));
        when(rescheduleCounts.countPatientReschedules(appointmentId)).thenReturn(0);
    }

    @Test
    void receptionistRescheduleUsesGuardLockedSnapshotWithoutPatientAuthorization() {
        Instant target = Instant.parse("2026-10-17T04:00:00Z");
        var expected = new CreatedAppointment(appointmentId, patientId, serviceId, doctorId, "CONFIRMED",
                "PATIENT_ONLINE", "knee pain", target, target.plusSeconds(1800), 30, 5,
                target.plusSeconds(2100), null, null, current.createdAt(), now);
        when(slots.generate(any())).thenReturn(List.of(new AvailableSlot(serviceId, doctorId, target,
                target.plusSeconds(1800), target.plusSeconds(2100))));
        when(appointments.reschedule(any(), eq(doctorId), eq(target), eq(target.plusSeconds(1800)), eq(accountId),
                eq("RECEPTIONIST"), eq("operational reason"), eq(now), any())).thenReturn(expected);
        String correlationId = UUID.randomUUID().toString();

        var result = handler.reschedule(appointmentId, new RescheduleAppointmentCommand(accountId,
                RescheduleAppointmentCommand.Actor.RECEPTIONIST, OffsetDateTime.ofInstant(target, ZoneId.of("UTC")),
                "operational reason", correlationId));

        assertEquals(expected, result);
        InOrder order = inOrder(guard, appointments);
        order.verify(guard).acquire();
        order.verify(appointments).findForUpdate(appointmentId);
        verifyNoInteractions(auth);
        var request = org.mockito.ArgumentCaptor.forClass(SlotAvailabilityRequest.class);
        verify(slots).generate(request.capture());
        assertEquals(Set.of(doctorId), request.getValue().doctorProfileIds());
        assertEquals(appointmentId, request.getValue().serviceContext().excludedAppointmentId());
        assertEquals(patientId, request.getValue().serviceContext().patientProfileId());
        assertEquals(30, request.getValue().serviceContext().consultationDuration().toMinutes());
        assertEquals(5, request.getValue().serviceContext().bufferDuration().toMinutes());
        verify(appointments).reschedule(current, doctorId, target, target.plusSeconds(1800), accountId, "RECEPTIONIST",
                "operational reason", now, correlationId);
    }

    @Test
    void receptionistCanRescheduleToAnotherEligibleDoctor() {
        UUID replacement = UUID.randomUUID();
        Instant target = Instant.parse("2026-10-17T04:00:00Z");
        when(assignments.findActiveDoctorProfileIds(serviceId)).thenReturn(List.of(replacement));
        when(doctors.findAcceptingDoctorsInActiveDirectory()).thenReturn(List.of(
                new fu.fa26.sep490.g58.otcms_be.staff.service.StaffAvailabilityProviderQueryService.AvailabilityProvider(replacement, "Replacement", true)));
        when(slots.generate(any())).thenReturn(List.of(new AvailableSlot(serviceId, replacement, target,
                target.plusSeconds(1800), target.plusSeconds(2100))));
        handler.reschedule(appointmentId, new RescheduleAppointmentCommand(accountId,
                RescheduleAppointmentCommand.Actor.RECEPTIONIST, OffsetDateTime.ofInstant(target, ZoneId.of("UTC")),
                replacement, "clinic request", "correlation"));
        verify(appointments).reschedule(current, replacement, target, target.plusSeconds(1800), accountId,
                "RECEPTIONIST", "clinic request", now, "correlation");
    }

    @Test
    void rejectsIneligibleReplacement() {
        UUID replacement = UUID.randomUUID();
        var command = new RescheduleAppointmentCommand(accountId, RescheduleAppointmentCommand.Actor.ADMIN,
                OffsetDateTime.parse("2026-10-17T04:00:00Z"), replacement, "clinic request", "correlation");
        assertEquals("DOCTOR_NOT_ELIGIBLE", assertThrows(AppointmentBookingException.class,
                () -> handler.reschedule(appointmentId, command)).code());
        verifyNoInteractions(slots);
    }

    @Test
    void receptionistMustSupplyReasonBeforeGuardOrPersistenceAccess() {
        var command = new RescheduleAppointmentCommand(accountId, RescheduleAppointmentCommand.Actor.RECEPTIONIST,
                OffsetDateTime.parse("2026-10-17T04:00:00Z"), "  ", UUID.randomUUID().toString());

        var failure = assertThrows(AppointmentBookingException.class,
                () -> handler.reschedule(appointmentId, command));

        assertEquals("VALIDATION_FAILED", failure.code());
        verifyNoInteractions(guard, appointments, slots);
    }

    @Test
    void patientCannotReschedulePaidOrUnpaidBookingAndNothingIsWritten() {
        Instant target = now.plusSeconds(3 * 86400L);
        var command = new RescheduleAppointmentCommand(accountId, RescheduleAppointmentCommand.Actor.PATIENT,
                OffsetDateTime.ofInstant(target, ZoneId.of("UTC")), null, UUID.randomUUID().toString());

        when(invoicePaidStatus.paidStatus(List.of(appointmentId))).thenReturn(Map.of(appointmentId, false));
        var unpaidFailure = assertThrows(AppointmentBookingException.class, () -> handler.reschedule(appointmentId, command));
        assertEquals("ACCESS_DENIED", unpaidFailure.code());

        when(invoicePaidStatus.paidStatus(List.of(appointmentId))).thenReturn(Map.of(appointmentId, true));
        var paidFailure = assertThrows(AppointmentBookingException.class, () -> handler.reschedule(appointmentId, command));
        assertEquals("ACCESS_DENIED", paidFailure.code());

        verifyNoInteractions(guard, auth, slots);
        verify(appointments, never()).reschedule(any(), any(), any(), any(), any(), any(), any(), any(), any());
    }

    @Test
    void receptionistHasNoTwoHourLimitOnAnAppointmentThatStartsSoon() {
        current = new ReschedulableAppointment(appointmentId, patientId, serviceId, doctorId, "CONFIRMED",
                "knee pain", now.plusSeconds(30 * 60L), now.plusSeconds(30 * 60L + 1800), 30, 5,
                "PATIENT_ONLINE", null, null, now.minusSeconds(86400));
        when(appointments.findForUpdate(appointmentId)).thenReturn(Optional.of(current));
        Instant target = now.plusSeconds(3 * 86400L);
        when(slots.generate(any())).thenReturn(List.of(new AvailableSlot(serviceId, doctorId, target,
                target.plusSeconds(1800), target.plusSeconds(2100))));
        var expected = new CreatedAppointment(appointmentId, patientId, serviceId, doctorId, "CONFIRMED",
                "PATIENT_ONLINE", "knee pain", target, target.plusSeconds(1800), 30, 5,
                target.plusSeconds(2100), null, null, current.createdAt(), now);
        doReturn(expected).when(appointments).reschedule(any(), any(), any(), any(), any(), any(), any(), any(), any());
        var command = new RescheduleAppointmentCommand(accountId, RescheduleAppointmentCommand.Actor.RECEPTIONIST,
                OffsetDateTime.ofInstant(target, ZoneId.of("UTC")), "clinic request", UUID.randomUUID().toString());

        assertEquals(expected, handler.reschedule(appointmentId, command));
        verify(appointments).reschedule(current, doctorId, target, target.plusSeconds(1800), accountId, "RECEPTIONIST",
                "clinic request", now, command.correlationId());
    }

    @Test
    void patientCanSelfRescheduleWhenAppointmentIsImpactedByDoctorUnavailability() {
        current = new ReschedulableAppointment(appointmentId, patientId, serviceId, doctorId, "CONFIRMED",
                "knee pain", now.plusSeconds(30 * 60L), now.plusSeconds(30 * 60L + 1800), 30, 5,
                "PATIENT_ONLINE", null, null, now.minusSeconds(86400));
        when(appointments.findForUpdate(appointmentId)).thenReturn(Optional.of(current));
        when(appointments.hasUnavailabilityImpact(appointmentId)).thenReturn(true);

        Instant target = now.plusSeconds(2 * 86400L);
        var expected = new CreatedAppointment(appointmentId, patientId, serviceId, doctorId, "CONFIRMED",
                "PATIENT_ONLINE", "knee pain", target, target.plusSeconds(1800), 30, 5,
                target.plusSeconds(2100), null, null, current.createdAt(), now);
        when(slots.generate(any())).thenReturn(List.of(new AvailableSlot(serviceId, doctorId, target,
                target.plusSeconds(1800), target.plusSeconds(2100))));
        when(appointments.reschedule(current, doctorId, target, target.plusSeconds(1800), accountId, "PATIENT",
                null, now, "corr-unavail")).thenReturn(expected);

        var result = handler.reschedule(appointmentId, new RescheduleAppointmentCommand(accountId,
                RescheduleAppointmentCommand.Actor.PATIENT, OffsetDateTime.ofInstant(target, ZoneId.of("UTC")),
                null, "corr-unavail"));

        assertEquals(expected, result);
        verify(appointments).hasUnavailabilityImpact(appointmentId);
        verifyNoInteractions(auth, invoicePaidStatus, rescheduleCounts);
        verify(appointments).reschedule(current, doctorId, target, target.plusSeconds(1800), accountId, "PATIENT",
                null, now, "corr-unavail");
    }

    @Test
    void receptionistCanReschedulePaidNoShowWithinSevenDaysAndRejectsBeyondSevenDays() {
        current = new ReschedulableAppointment(appointmentId, patientId, serviceId, doctorId, "NO_SHOW",
                "knee pain", now.minusSeconds(3600), now.minusSeconds(1800), 30, 5,
                "PATIENT_ONLINE", null, null, now.minusSeconds(86400));
        when(appointments.findForUpdate(appointmentId)).thenReturn(Optional.of(current));
        when(invoicePaidStatus.paidStatus(List.of(appointmentId))).thenReturn(Map.of(appointmentId, true));

        Instant daySevenTarget = now.plusSeconds(7 * 86400L + 4 * 3600L);
        var expected = new CreatedAppointment(appointmentId, patientId, serviceId, doctorId, "CONFIRMED",
                "PATIENT_ONLINE", "knee pain", daySevenTarget, daySevenTarget.plusSeconds(1800), 30, 5,
                daySevenTarget.plusSeconds(2100), null, null, current.createdAt(), now);
        when(slots.generate(any())).thenReturn(List.of(new AvailableSlot(serviceId, doctorId, daySevenTarget,
                daySevenTarget.plusSeconds(1800), daySevenTarget.plusSeconds(2100))));
        when(appointments.reschedule(current, doctorId, daySevenTarget, daySevenTarget.plusSeconds(1800),
                accountId, "RECEPTIONIST", "no-show recovery", now, "corr-7d")).thenReturn(expected);

        var ok = handler.reschedule(appointmentId, new RescheduleAppointmentCommand(accountId,
                RescheduleAppointmentCommand.Actor.RECEPTIONIST,
                OffsetDateTime.ofInstant(daySevenTarget, ZoneId.of("UTC")), "no-show recovery", "corr-7d"));
        assertEquals(expected, ok);

        Instant dayEightTarget = now.plusSeconds(8 * 86400L + 4 * 3600L);
        var beyondWindow = new RescheduleAppointmentCommand(accountId,
                RescheduleAppointmentCommand.Actor.RECEPTIONIST,
                OffsetDateTime.ofInstant(dayEightTarget, ZoneId.of("UTC")), "no-show recovery", "corr-8d");
        var failure = assertThrows(AppointmentBookingException.class,
                () -> handler.reschedule(appointmentId, beyondWindow));
        assertEquals("BOOKING_WINDOW_VIOLATION", failure.code());
    }

    @Test
    void receptionistCannotRescheduleUnpaidNoShowAppointment() {
        current = new ReschedulableAppointment(appointmentId, patientId, serviceId, doctorId, "NO_SHOW",
                "knee pain", now.minusSeconds(3600), now.minusSeconds(1800), 30, 5,
                "PATIENT_ONLINE", null, null, now.minusSeconds(86400));
        when(appointments.findForUpdate(appointmentId)).thenReturn(Optional.of(current));
        when(invoicePaidStatus.paidStatus(List.of(appointmentId))).thenReturn(Map.of(appointmentId, false));

        Instant target = now.plusSeconds(2 * 86400L);
        var command = new RescheduleAppointmentCommand(accountId, RescheduleAppointmentCommand.Actor.RECEPTIONIST,
                OffsetDateTime.ofInstant(target, ZoneId.of("UTC")), "no-show recovery", "corr-unpaid");

        var failure = assertThrows(AppointmentBookingException.class,
                () -> handler.reschedule(appointmentId, command));
        assertEquals("APPOINTMENT_NOT_CHANGEABLE", failure.code());
        verifyNoInteractions(slots);
        verify(appointments, never()).reschedule(any(), any(), any(), any(), any(), any(), any(), any(), any());
    }

    @Test
    void rejectsReschedulingToAPastTime() {
        Instant pastTarget = now.minusSeconds(60);
        var command = new RescheduleAppointmentCommand(accountId, RescheduleAppointmentCommand.Actor.RECEPTIONIST,
                OffsetDateTime.ofInstant(pastTarget, ZoneId.of("UTC")), "clinic request", "corr-past");

        var failure = assertThrows(AppointmentBookingException.class,
                () -> handler.reschedule(appointmentId, command));

        assertEquals("BOOKING_TIME_IN_PAST", failure.code());
        verifyNoInteractions(slots);
        verify(appointments, never()).reschedule(any(), any(), any(), any(), any(), any(), any(), any(), any());
    }

    @Test
    void rejectsReschedulingClosedAppointmentStatuses() {
        Instant target = now.plusSeconds(2 * 86400L);
        var command = new RescheduleAppointmentCommand(accountId, RescheduleAppointmentCommand.Actor.RECEPTIONIST,
                OffsetDateTime.ofInstant(target, ZoneId.of("UTC")), "clinic request", "corr-closed");

        for (String closedStatus : List.of("COMPLETED", "CANCELLED")) {
            current = new ReschedulableAppointment(appointmentId, patientId, serviceId, doctorId, closedStatus,
                    "knee pain", now.plusSeconds(4 * 86400L), now.plusSeconds(4 * 86400L + 1800), 30, 5,
                    "PATIENT_ONLINE", null, null, now.minusSeconds(86400));
            when(appointments.findForUpdate(appointmentId)).thenReturn(Optional.of(current));

            var failure = assertThrows(AppointmentBookingException.class,
                    () -> handler.reschedule(appointmentId, command));
            assertEquals("APPOINTMENT_NOT_CHANGEABLE", failure.code());
        }

        verifyNoInteractions(slots);
        verify(appointments, never()).reschedule(any(), any(), any(), any(), any(), any(), any(), any(), any());
    }
}
