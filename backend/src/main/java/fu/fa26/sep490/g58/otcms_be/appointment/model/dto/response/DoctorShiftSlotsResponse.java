package fu.fa26.sep490.g58.otcms_be.appointment.model.dto.response;

import fu.fa26.sep490.g58.otcms_be.appointment.model.DoctorShiftSlotStatus;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record DoctorShiftSlotsResponse(UUID shiftId, UUID doctorProfileId, boolean bookingPublished,
        Counts counts, List<Slot> slots) {
    public DoctorShiftSlotsResponse {
        slots = List.copyOf(slots);
    }
    public record Counts(int total, int available, int booked, int reserved, int blocked, int past, int unpublished) { }
    public record Slot(Instant startTime, Instant endTime, DoctorShiftSlotStatus status) { }
}
