package fu.fa26.sep490.g58.otcms_be.appointment.service;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/** Public Appointment queries used by guarded Admin mutations. */
public interface AppointmentMutationImpactService {
    List<OccupiedBookingInterval> findProtectedBookingIntervals(UUID doctorId);
    List<OccupiedBookingInterval> findProtectedBookingIntervals(UUID doctorId, Instant fromInclusive,
            Instant toExclusive);
    long countBookingsForAssignment(UUID doctorId, UUID serviceId);
    boolean hasUpcomingLiveBookings(UUID patientProfileId);
    void markImpactedByUnavailability(List<UUID> appointmentIds, UUID unavailabilityRequestId, String doctorName);
    void scheduleRefundForUnavailability(UUID appointmentId, Instant refundAppointmentTime, String reason);
    void enableRefundForUnavailability(UUID appointmentId);
    void requestRefundByPatient(UUID appointmentId, UUID actorAccountId, LocalDate refundDate, String reason);
    Set<UUID> findUnavailabilityImpactedIds(List<UUID> appointmentIds);
    Set<UUID> findRefundEligibleIds(List<UUID> appointmentIds);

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
