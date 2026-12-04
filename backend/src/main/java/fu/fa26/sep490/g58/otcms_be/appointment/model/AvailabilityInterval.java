package fu.fa26.sep490.g58.otcms_be.appointment.model;


import java.time.Instant;
import java.util.List;
import java.util.UUID;

public class AvailabilityInterval {
    private final Instant startsAt;
    private final Instant endsAt;
    private final int slotDurationMinutes;
    private final int endBufferMinutes;
    private final UUID shiftId;
    private final boolean bookingPublished;
    private final List<Instant> blockedSlotStarts;
    private final Instant slotCadenceAnchorAt;
    public AvailabilityInterval(Instant startsAt, Instant endsAt) {
        this(startsAt, endsAt, 0, 0, null, true, List.of());
    }
    public AvailabilityInterval(Instant startsAt, Instant endsAt, int slotDurationMinutes, int endBufferMinutes) {
        this(startsAt, endsAt, slotDurationMinutes, endBufferMinutes, null, true, List.of());
    }
    public AvailabilityInterval(Instant startsAt, Instant endsAt, int slotDurationMinutes, int endBufferMinutes,
                                UUID shiftId, boolean bookingPublished, List<Instant> blockedSlotStarts) {
        this(startsAt, endsAt, slotDurationMinutes, endBufferMinutes, shiftId, bookingPublished,
                blockedSlotStarts, null);
    }
    public AvailabilityInterval(Instant startsAt, Instant endsAt, int slotDurationMinutes, int endBufferMinutes,
                                UUID shiftId, boolean bookingPublished, List<Instant> blockedSlotStarts,
                                Instant slotCadenceAnchorAt) {
        if (startsAt == null || endsAt == null || !startsAt.isBefore(endsAt)) {
            throw new IllegalArgumentException("Availability interval must be a positive half-open range");
        }
        if (slotDurationMinutes < 0 || endBufferMinutes < 0) {
            throw new IllegalArgumentException("Shift slot policy values cannot be negative");
        }
        this.startsAt = startsAt;
        this.endsAt = endsAt;
        this.slotDurationMinutes = slotDurationMinutes;
        this.endBufferMinutes = endBufferMinutes;
        this.shiftId = shiftId;
        this.bookingPublished = bookingPublished;
        this.blockedSlotStarts = blockedSlotStarts == null ? List.of() : List.copyOf(blockedSlotStarts);
        this.slotCadenceAnchorAt = slotCadenceAnchorAt;
    }
    public Instant getStartsAt() { return startsAt; }
    public Instant startsAt() { return startsAt; }
    public Instant getEndsAt() { return endsAt; }
    public Instant endsAt() { return endsAt; }
    public int slotDurationMinutes() { return slotDurationMinutes; }
    public int endBufferMinutes() { return endBufferMinutes; }
    public UUID shiftId() { return shiftId; }
    public boolean bookingPublished() { return bookingPublished; }
    public List<Instant> blockedSlotStarts() { return blockedSlotStarts; }
    public Instant slotCadenceAnchorAt() { return slotCadenceAnchorAt == null ? startsAt : slotCadenceAnchorAt; }
    public boolean overlaps(AvailabilityInterval other) {
        return startsAt.isBefore(other.endsAt) && endsAt.isAfter(other.startsAt);
    }

    public boolean contains(AvailabilityInterval other) {
        return !other.startsAt.isBefore(startsAt) && !other.endsAt.isAfter(endsAt);
    }
}
