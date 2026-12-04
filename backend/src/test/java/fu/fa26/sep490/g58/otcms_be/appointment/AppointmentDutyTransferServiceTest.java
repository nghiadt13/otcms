package fu.fa26.sep490.g58.otcms_be.appointment;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import fu.fa26.sep490.g58.otcms_be.appointment.exception.AppointmentBookingException;
import fu.fa26.sep490.g58.otcms_be.appointment.model.ReassignableAppointment;
import fu.fa26.sep490.g58.otcms_be.appointment.repository.AppointmentOccupancyRepository;
import fu.fa26.sep490.g58.otcms_be.appointment.repository.AppointmentReassignmentRepository;
import fu.fa26.sep490.g58.otcms_be.appointment.service.impl.AppointmentDutyTransferServiceImpl;
import fu.fa26.sep490.g58.otcms_be.common.audit.AuditLogWriter;
import fu.fa26.sep490.g58.otcms_be.notification.service.NotificationPublisher;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffAvailabilityProviderQueryService;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class AppointmentDutyTransferServiceTest {
    private final AppointmentReassignmentRepository repository = mock(AppointmentReassignmentRepository.class);
    private final AppointmentOccupancyRepository occupancy = mock(AppointmentOccupancyRepository.class);
    private final AuditLogWriter audit = mock(AuditLogWriter.class);
    private final NotificationPublisher notifications = mock(NotificationPublisher.class);
    private final StaffAvailabilityProviderQueryService providers = mock(StaffAvailabilityProviderQueryService.class);
    private final Instant now = Instant.parse("2026-12-04T00:00:00Z");
    private final AppointmentDutyTransferServiceImpl service = new AppointmentDutyTransferServiceImpl(
            repository, occupancy, audit, notifications, providers, Clock.fixed(now, ZoneOffset.UTC));

    @Test
    void mapsOverlappingCandidatesIncludingUnpaidHolds() {
        UUID doctor = UUID.randomUUID(), id = UUID.randomUUID(), patient = UUID.randomUUID(), svc = UUID.randomUUID();
        Instant starts = now.plusSeconds(60), ends = starts.plusSeconds(1800);
        Object[] row = {id, patient, svc, null, starts, ends, ends, "AWAITING_PAYMENT", 30, 0};
        when(repository.findDutyTransferCandidates(doctor, now, ends, now)).thenReturn(List.<Object[]>of(row));
        var candidate = service.findCandidates(doctor, now, ends).getFirst();
        assertEquals(id, candidate.appointmentId());
        assertEquals("AWAITING_PAYMENT", candidate.status());
        assertEquals(ends, candidate.occupiedUntil());
    }

    @Test
    void refusesToMoveAnAppointmentThatHasStarted() {
        UUID id = UUID.randomUUID(), doctor = UUID.randomUUID(), target = UUID.randomUUID();
        var current = new ReassignableAppointment(id, UUID.randomUUID(), UUID.randomUUID(), doctor,
                "IN_PROGRESS", "ONLINE", null, now, now.plusSeconds(1800), 30, 0, null, null, now);
        when(repository.findForUpdate(id)).thenReturn(Optional.of(current));
        assertThrows(AppointmentBookingException.class,
                () -> service.reassign(id, doctor, target, UUID.randomUUID(), "test"));
        verify(repository, never()).updateDoctorForDutyTransfer(any(), any(), any(), any());
        verifyNoInteractions(notifications);
    }

    @Test
    void acceptsCheckedInAppointmentWithoutChangingItsStatus() {
        UUID id = UUID.randomUUID(), doctor = UUID.randomUUID(), target = UUID.randomUUID(), patient = UUID.randomUUID();
        var current = new ReassignableAppointment(id, patient, UUID.randomUUID(), doctor,
                "CHECKED_IN", "ONLINE", null, now, now.plusSeconds(1800), 30, 0, UUID.randomUUID(), null, now);
        when(repository.findForUpdate(id)).thenReturn(Optional.of(current));
        when(repository.updateDoctorForDutyTransfer(eq(id), eq(doctor), eq(target), any())).thenReturn(1);
        when(providers.findDoctorDisplayName(target)).thenReturn(Optional.of("Xuân"));
        service.reassign(id, doctor, target, UUID.randomUUID(), "test");
        verify(repository).updateDoctorForDutyTransfer(eq(id), eq(doctor), eq(target), any());
        verify(notifications).publishToPatient(eq(patient), any());
    }
}
