package fu.fa26.sep490.g58.otcms_be.appointment.service;

import fu.fa26.sep490.g58.otcms_be.appointment.model.AvailableSlot;
import fu.fa26.sep490.g58.otcms_be.appointment.model.SlotAvailabilityRequest;

import java.util.List;
import java.time.Instant;
import java.util.UUID;

public interface GenerateAvailableSlotsService {
    List<AvailableSlot> generate(SlotAvailabilityRequest request);

    /** Acquires the staff-owned shift row lock within the caller's guarded booking transaction. */
    default void lockShiftForBooking(UUID doctorProfileId, Instant startsAt, Instant occupiedUntil) { }
}
