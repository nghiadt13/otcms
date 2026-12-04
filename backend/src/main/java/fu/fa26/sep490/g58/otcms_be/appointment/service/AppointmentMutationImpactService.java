package fu.fa26.sep490.g58.otcms_be.appointment.service;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Public Appointment queries used by guarded Admin mutations. */
public interface AppointmentMutationImpactService {
    List<OccupiedBookingInterval> findProtectedBookingIntervals(UUID doctorId);
    List<OccupiedBookingInterval> findProtectedBookingIntervals(UUID doctorId, Instant fromInclusive,
            Instant toExclusive);
    long countBookingsForAssignment(UUID doctorId, UUID serviceId);
    boolean hasUpcomingLiveBookings(UUID patientProfileId);

    class OccupiedBookingInterval {
        private final UUID appointmentId;
        private final Instant startsAt;
        private final Instant occupiedUntil;
        private final String status;

        public OccupiedBookingInterval(Instant startsAt, Instant occupiedUntil) {
            this(null, startsAt, occupiedUntil, null);
        }

        public OccupiedBookingInterval(UUID appointmentId, Instant startsAt, Instant occupiedUntil, String status) {
            this.appointmentId = appointmentId;
            this.startsAt = startsAt;
            this.occupiedUntil = occupiedUntil;
            this.status = status;
        }

        public UUID appointmentId() { return appointmentId; }
        public Instant startsAt() { return startsAt; }
        public Instant occupiedUntil() { return occupiedUntil; }
        public String status() { return status; }
    }
}
