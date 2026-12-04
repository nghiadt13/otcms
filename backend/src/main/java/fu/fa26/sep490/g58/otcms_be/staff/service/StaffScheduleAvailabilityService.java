package fu.fa26.sep490.g58.otcms_be.staff.service;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import java.util.Optional;

/** Staff-owned, bounded shift intervals for slot calculation. */
    public interface StaffScheduleAvailabilityService {
    List<DoctorSchedule> findSchedules(Collection<UUID> doctorProfileIds,
                                       Instant fromInclusive, Instant toExclusive);
    Optional<Interval> findShift(UUID doctorProfileId, UUID shiftId);

    /** Locks the covering shift row in the caller's transaction before a booking write revalidates it. */
    default void lockShiftForBooking(UUID doctorProfileId, Instant startsAt, Instant occupiedUntil) { }

        static class DoctorSchedule {
    private final UUID doctorProfileId;
    private final List<Interval> shifts;
    private final List<TimeRange> unavailableIntervals;
    public DoctorSchedule(UUID doctorProfileId, List<Interval> shifts) {
        this(doctorProfileId, shifts, List.of());
    }
    public DoctorSchedule(UUID doctorProfileId, List<Interval> shifts, List<TimeRange> unavailableIntervals) {
        shifts = List.copyOf(shifts);
        this.doctorProfileId = doctorProfileId;
        this.shifts = shifts;
        this.unavailableIntervals = unavailableIntervals == null ? List.of() : List.copyOf(unavailableIntervals);
    }
    public UUID getDoctorProfileId() { return doctorProfileId; }
    public UUID doctorProfileId() { return doctorProfileId; }
    public List<Interval> getShifts() { return shifts; }
    public List<Interval> shifts() { return shifts; }
    public List<TimeRange> unavailableIntervals() { return unavailableIntervals; }
}

    static class TimeRange {
    private final Instant startsAt;
    private final Instant endsAt;
    public TimeRange(Instant startsAt, Instant endsAt) {
        if (startsAt == null || endsAt == null || !startsAt.isBefore(endsAt)) {
            throw new IllegalArgumentException("Unavailable interval must have positive duration");
        }
        this.startsAt = startsAt;
        this.endsAt = endsAt;
    }
    public Instant startsAt() { return startsAt; }
    public Instant endsAt() { return endsAt; }
}

        static class Interval {
    private final UUID shiftId;
    private final Instant startsAt;
    private final Instant endsAt;
    private final Integer slotDurationMinutes;
    private final Integer endBufferMinutes;
    private final Instant slotCadenceAnchorAt;
    private final boolean bookingPublished;
    private final List<Instant> blockedSlotStarts;
    public Interval(Instant startsAt, Instant endsAt) {
        this(null, startsAt, endsAt, null, null, true, List.of());
    }
    public Interval(Instant startsAt, Instant endsAt, Integer slotDurationMinutes, Integer endBufferMinutes) {
        this(null, startsAt, endsAt, slotDurationMinutes, endBufferMinutes, true, List.of());
    }
    public Interval(UUID shiftId, Instant startsAt, Instant endsAt, Integer slotDurationMinutes,
                    Integer endBufferMinutes, boolean bookingPublished, List<Instant> blockedSlotStarts) {
        this(shiftId, startsAt, endsAt, slotDurationMinutes, endBufferMinutes, bookingPublished,
                blockedSlotStarts, null);
    }
    public Interval(UUID shiftId, Instant startsAt, Instant endsAt, Integer slotDurationMinutes,
                    Integer endBufferMinutes, boolean bookingPublished, List<Instant> blockedSlotStarts,
                    Instant slotCadenceAnchorAt) {
        this.shiftId = shiftId;
        this.startsAt = startsAt;
        this.endsAt = endsAt;
        this.slotDurationMinutes = slotDurationMinutes;
        this.endBufferMinutes = endBufferMinutes;
        this.slotCadenceAnchorAt = slotCadenceAnchorAt;
        this.bookingPublished = bookingPublished;
        this.blockedSlotStarts = blockedSlotStarts == null ? List.of() : List.copyOf(blockedSlotStarts);
    }
    public UUID shiftId() { return shiftId; }
    public Instant getStartsAt() { return startsAt; }
    public Instant startsAt() { return startsAt; }
    public Instant getEndsAt() { return endsAt; }
    public Instant endsAt() { return endsAt; }
    public Integer slotDurationMinutes() { return slotDurationMinutes; }
    public Integer endBufferMinutes() { return endBufferMinutes; }
    public Instant slotCadenceAnchorAt() { return slotCadenceAnchorAt; }
    public boolean bookingPublished() { return bookingPublished; }
    public List<Instant> blockedSlotStarts() { return blockedSlotStarts; }
}
}
