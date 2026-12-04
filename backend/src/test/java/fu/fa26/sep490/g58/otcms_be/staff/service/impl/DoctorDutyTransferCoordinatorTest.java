package fu.fa26.sep490.g58.otcms_be.staff.service.impl;

import fu.fa26.sep490.g58.otcms_be.appointment.service.AppointmentDutyTransferService;
import fu.fa26.sep490.g58.otcms_be.appointment.service.AppointmentDutyTransferService.Candidate;
import fu.fa26.sep490.g58.otcms_be.notification.service.NotificationPublisher;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.service.ServiceDoctorAssignmentQueryService;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.response.DutyTransferPreview;
import fu.fa26.sep490.g58.otcms_be.staff.model.entity.DoctorWorkShiftJpaEntity;
import fu.fa26.sep490.g58.otcms_be.staff.repository.DoctorWorkShiftRepository;
import fu.fa26.sep490.g58.otcms_be.staff.repository.StaffProfileRepository;
import fu.fa26.sep490.g58.otcms_be.visit.service.VisitCareReservationQueryService;
import fu.fa26.sep490.g58.otcms_be.visit.service.VisitDutyTransferService;
import fu.fa26.sep490.g58.otcms_be.visit.service.VisitDutyTransferService.Disposition;
import fu.fa26.sep490.g58.otcms_be.visit.service.VisitDutyTransferService.VisitDutyTransferState;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class DoctorDutyTransferCoordinatorTest {
    private final AppointmentDutyTransferService appointments = mock(AppointmentDutyTransferService.class);
    private final VisitDutyTransferService visits = mock(VisitDutyTransferService.class);
    private final VisitCareReservationQueryService reservations = mock(VisitCareReservationQueryService.class);
    private final ServiceDoctorAssignmentQueryService assignments = mock(ServiceDoctorAssignmentQueryService.class);
    private final DoctorWorkShiftRepository shifts = mock(DoctorWorkShiftRepository.class);
    private final StaffProfileRepository profiles = mock(StaffProfileRepository.class);
    private final NotificationPublisher notifications = mock(NotificationPublisher.class);
    private final fu.fa26.sep490.g58.otcms_be.staff.service.StaffScheduleAvailabilityService availability =
            mock(fu.fa26.sep490.g58.otcms_be.staff.service.StaffScheduleAvailabilityService.class);
    private final DoctorDutyTransferCoordinator coordinator = new DoctorDutyTransferCoordinator(
            appointments, visits, reservations, assignments, shifts, profiles, notifications, availability,
            java.time.Clock.systemUTC());
    private final UUID source = UUID.randomUUID(), target = UUID.randomUUID(), room = UUID.randomUUID();
    private final UUID service = UUID.randomUUID(), patient = UUID.randomUUID();
    private final Instant start = Instant.parse("2026-12-07T02:30:00Z"), end = start.plusSeconds(3600);
    private final DoctorWorkShiftJpaEntity shift = new DoctorWorkShiftJpaEntity(UUID.randomUUID(), source,
            start.minusSeconds(3600), end.plusSeconds(3600), room);

    @BeforeEach
    void setup() {
        when(assignments.findActiveDoctorProfileIds(service)).thenReturn(List.of(target));
    }

    private Candidate candidate(Instant from, Instant to, String status) {
        return new Candidate(UUID.randomUUID(), patient, service, null, from, to, to, status, 10, 0);
    }

    private DutyTransferPreview.Item item(DoctorDutyTransferCoordinator.Plan plan, UUID appointmentId) {
        return plan.preview().items().stream().filter(i -> appointmentId.equals(i.appointmentId())).findFirst().orElseThrow();
    }

    @Test
    void usesExistingCoveringShiftToAcceptAppointmentCrossingBoundary() {
        var existing = new DoctorWorkShiftJpaEntity(UUID.randomUUID(), target, start.minusSeconds(3600), end, UUID.randomUUID());
        when(shifts.findAllByDoctorProfileIdOrderByStartsAtAscIdAsc(target)).thenReturn(List.of(existing));
        var c = candidate(start.minusSeconds(1800), start.plusSeconds(600), "CONFIRMED");
        when(appointments.findCandidates(source, start, end)).thenReturn(List.of(c));
        when(visits.inspect(c.appointmentId(), source)).thenReturn(new VisitDutyTransferState(null, Disposition.NO_VISIT, null));

        var result = coordinator.plan(shift, target, start, end);

        assertTrue(result.existingShift());
        assertEquals(existing.roomId(), result.targetRoomId());
        assertEquals("TRANSFER", item(result, c.appointmentId()).disposition());
    }

    @Test
    void blocksCrossingAppointmentWhenNewShiftDoesNotCoverWholeAppointment() {
        var c = candidate(start.minusSeconds(1800), start.plusSeconds(600), "CONFIRMED");
        when(appointments.findCandidates(source, start, end)).thenReturn(List.of(c));
        when(visits.inspect(c.appointmentId(), source)).thenReturn(new VisitDutyTransferState(null, Disposition.NO_VISIT, null));

        var result = coordinator.plan(shift, target, start, end);

        assertFalse(result.preview().canConfirm());
        assertEquals("BLOCKED", item(result, c.appointmentId()).disposition());
        assertTrue(item(result, c.appointmentId()).reason().contains("toàn bộ"));
    }

    @Test
    void classifiesCalledVisitAsRetainedAndPaymentHoldAsBlocked() {
        var called = candidate(start, start.plusSeconds(600), "CHECKED_IN");
        var hold = candidate(start.plusSeconds(1200), start.plusSeconds(1800), "AWAITING_PAYMENT");
        when(appointments.findCandidates(source, start, end)).thenReturn(List.of(called, hold));
        when(visits.inspect(called.appointmentId(), source)).thenReturn(new VisitDutyTransferState(UUID.randomUUID(), Disposition.CONTINUE, null));
        when(visits.inspect(hold.appointmentId(), source)).thenReturn(new VisitDutyTransferState(null, Disposition.NO_VISIT, null));

        var result = coordinator.plan(shift, target, start, end);

        assertEquals("RETAIN", item(result, called.appointmentId()).disposition());
        assertEquals("BLOCKED", item(result, hold.appointmentId()).disposition());
        assertFalse(result.preview().canConfirm());
    }

    @Test
    void refusesPartiallyOverlappingTargetShiftAndOccupiedRoom() {
        var overlapping = new DoctorWorkShiftJpaEntity(UUID.randomUUID(), target, start.plusSeconds(1200), end.plusSeconds(1200), room);
        when(shifts.findAllByDoctorProfileIdOrderByStartsAtAscIdAsc(target)).thenReturn(List.of(overlapping));
        var result = coordinator.plan(shift, target, start, end);
        assertFalse(result.preview().canConfirm());
        assertTrue(result.preview().items().stream().anyMatch(i -> "BLOCKED".equals(i.disposition())));

        when(shifts.findAllByDoctorProfileIdOrderByStartsAtAscIdAsc(target)).thenReturn(List.of());
        when(shifts.existsRoomOverlap(room, start, end, shift.id())).thenReturn(true);
        result = coordinator.plan(shift, target, start, end);
        assertFalse(result.preview().canConfirm());
        assertTrue(result.preview().items().stream().anyMatch(i -> i.reason().contains("Phòng")));
    }

    @Test
    void abortsTransferIfVisitWasCalledAfterPreview() {
        var c = candidate(start, start.plusSeconds(600), "CONFIRMED");
        var preview = new DutyTransferPreview(List.of(new DutyTransferPreview.Item(c.appointmentId(), c.startsAt(), c.endsAt(), "TRANSFER", null)), true);
        var plan = new DoctorDutyTransferCoordinator.Plan(preview, false, room);
        when(visits.inspect(c.appointmentId(), source)).thenReturn(new VisitDutyTransferState(UUID.randomUUID(), Disposition.CONTINUE, null));

        assertThrows(IllegalStateException.class, () -> coordinator.transfer(plan, source, target, UUID.randomUUID(), "correlation", start, end));
        verify(appointments, never()).reassign(any(), any(), any(), any(), any());
    }
}
