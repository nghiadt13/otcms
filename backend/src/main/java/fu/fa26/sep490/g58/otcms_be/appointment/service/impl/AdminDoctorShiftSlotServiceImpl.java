package fu.fa26.sep490.g58.otcms_be.appointment.service.impl;

import fu.fa26.sep490.g58.otcms_be.appointment.exception.AppointmentAvailabilityException;
import fu.fa26.sep490.g58.otcms_be.appointment.model.AvailabilityInterval;
import fu.fa26.sep490.g58.otcms_be.appointment.model.DoctorBookingOccupancy;
import fu.fa26.sep490.g58.otcms_be.appointment.model.DoctorShiftSlot;
import fu.fa26.sep490.g58.otcms_be.appointment.model.DoctorShiftSlotStatus;
import fu.fa26.sep490.g58.otcms_be.appointment.model.dto.response.DoctorShiftSlotsResponse;
import fu.fa26.sep490.g58.otcms_be.appointment.repository.AppointmentOccupancyRepository;
import fu.fa26.sep490.g58.otcms_be.appointment.service.AdminDoctorShiftSlotService;
import fu.fa26.sep490.g58.otcms_be.config.AppointmentBookingProperties;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffScheduleAvailabilityService;
import fu.fa26.sep490.g58.otcms_be.visit.service.VisitCareReservationQueryService;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AdminDoctorShiftSlotServiceImpl implements AdminDoctorShiftSlotService {
    private final StaffScheduleAvailabilityService shifts;
    private final AppointmentOccupancyRepository appointments;
    private final VisitCareReservationQueryService careReservations;
    private final AppointmentBookingProperties properties;
    private final Clock clock;

    public AdminDoctorShiftSlotServiceImpl(StaffScheduleAvailabilityService shifts,
            AppointmentOccupancyRepository appointments, VisitCareReservationQueryService careReservations,
            AppointmentBookingProperties properties, Clock clock) {
        this.shifts = shifts;
        this.appointments = appointments;
        this.careReservations = careReservations;
        this.properties = properties;
        this.clock = clock;
    }

    @Override
    @Transactional(readOnly = true)
    public DoctorShiftSlotsResponse getSlots(UUID doctorProfileId, UUID shiftId) {
        if (doctorProfileId == null || shiftId == null) {
            throw new AppointmentAvailabilityException("VALIDATION_FAILED");
        }
        var shift = shifts.findShift(doctorProfileId, shiftId)
                .orElseThrow(() -> new AppointmentAvailabilityException("RESOURCE_NOT_FOUND"));

        int duration = shift.slotDurationMinutes() == null
                ? properties.slotIntervalMinutes() : shift.slotDurationMinutes();
        int endBuffer = shift.endBufferMinutes() == null
                ? properties.defaultEndBufferMinutes() : shift.endBufferMinutes();
        Instant bookableUntil = shift.endsAt().minus(Duration.ofMinutes(endBuffer));
        Instant now = clock.instant();
        List<DoctorBookingOccupancy> bookings = appointments.findBookingOccupanciesForShift(doctorProfileId,
                shift.startsAt(), shift.endsAt(), now);
        var care = careReservations.findActiveCareReservations(Set.of(doctorProfileId), shift.startsAt(), shift.endsAt());
        List<DoctorShiftSlot> slots = new ArrayList<>();
        EnumMap<DoctorShiftSlotStatus, Integer> counts = new EnumMap<>(DoctorShiftSlotStatus.class);
        for (DoctorShiftSlotStatus status : DoctorShiftSlotStatus.values()) counts.put(status, 0);

        Instant firstStart = shift.slotCadenceAnchorAt() == null ? shift.startsAt() : shift.slotCadenceAnchorAt();
        while (firstStart.isBefore(shift.startsAt())) firstStart = firstStart.plus(Duration.ofMinutes(duration));
        for (Instant start = firstStart; ; start = start.plus(Duration.ofMinutes(duration))) {
            Instant end = start.plus(Duration.ofMinutes(duration));
            // A final start may still be bookable for a shorter service even when a full configured slot
            // would extend into the end buffer. Keep it visible so admins can block that patient start.
            if (!start.isBefore(bookableUntil) || end.isAfter(shift.endsAt())) break;
            AvailabilityInterval slotInterval = new AvailabilityInterval(start, end);
            DoctorShiftSlotStatus status = status(shift, slotInterval, bookings, care, now);
            slots.add(new DoctorShiftSlot(start, end, status));
            counts.compute(status, (ignored, count) -> count + 1);
        }
        var countResponse = new DoctorShiftSlotsResponse.Counts(slots.size(),
                counts.get(DoctorShiftSlotStatus.AVAILABLE), counts.get(DoctorShiftSlotStatus.BOOKED),
                counts.get(DoctorShiftSlotStatus.RESERVED), counts.get(DoctorShiftSlotStatus.BLOCKED),
                counts.get(DoctorShiftSlotStatus.PAST), counts.get(DoctorShiftSlotStatus.UNPUBLISHED));
        return new DoctorShiftSlotsResponse(shiftId, doctorProfileId, shift.bookingPublished(), countResponse,
                slots.stream().map(slot -> new DoctorShiftSlotsResponse.Slot(slot.startsAt(), slot.endsAt(),
                        slot.status())).toList());
    }

    private DoctorShiftSlotStatus status(StaffScheduleAvailabilityService.Interval shift,
            AvailabilityInterval slot, List<DoctorBookingOccupancy> bookings,
            List<VisitCareReservationQueryService.CareReservation> care, Instant now) {
        if (!shift.bookingPublished()) return DoctorShiftSlotStatus.UNPUBLISHED;
        boolean awaitingPayment = bookings.stream().anyMatch(booking -> "AWAITING_PAYMENT".equals(booking.status())
                && overlaps(slot.startsAt(), slot.endsAt(), booking.startsAt(), booking.occupiedUntil()));
        if (awaitingPayment) return DoctorShiftSlotStatus.RESERVED;
        boolean booked = bookings.stream().anyMatch(booking -> !"AWAITING_PAYMENT".equals(booking.status())
                && overlaps(slot.startsAt(), slot.endsAt(), booking.startsAt(), booking.occupiedUntil()));
        if (booked) return DoctorShiftSlotStatus.BOOKED;
        boolean activeCare = care.stream().anyMatch(reservation -> overlaps(slot.startsAt(), slot.endsAt(),
                reservation.startsAt(), reservation.endsAt()));
        if (activeCare) return DoctorShiftSlotStatus.RESERVED;
        Duration blockLength = Duration.ofMinutes(shift.slotDurationMinutes() == null
                ? properties.slotIntervalMinutes() : shift.slotDurationMinutes());
        boolean blocked = shift.blockedSlotStarts().stream().anyMatch(start ->
                overlaps(slot.startsAt(), slot.endsAt(), start, start.plus(blockLength)));
        if (blocked) return DoctorShiftSlotStatus.BLOCKED;
        if (slot.startsAt().isBefore(now)) return DoctorShiftSlotStatus.PAST;
        return DoctorShiftSlotStatus.AVAILABLE;
    }

    private boolean overlaps(Instant startA, Instant endA, Instant startB, Instant endB) {
        return startA.isBefore(endB) && endA.isAfter(startB);
    }
}
