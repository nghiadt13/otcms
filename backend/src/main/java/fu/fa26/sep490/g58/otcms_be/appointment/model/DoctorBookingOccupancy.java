package fu.fa26.sep490.g58.otcms_be.appointment.model;

import java.time.Instant;

public record DoctorBookingOccupancy(Instant startsAt, Instant occupiedUntil, String status) { }
