package fu.fa26.sep490.g58.otcms_be.appointment.service;

import fu.fa26.sep490.g58.otcms_be.billing.service.BillingRefundService;
import java.time.Instant;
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
    /** The admin cancels the booking and sets the day the patient collects the refund; the cancellation is audited. */
    void scheduleRefundForUnavailability(UUID appointmentId, Instant refundAppointmentTime, String reason,
            UUID actorAccountId);
    /**
     * The doctor is absent with no replacement: let the patient choose to reschedule or get a refund. A booked
     * appointment stays booked; a checked-in one leaves the waiting queue and goes back to booked first.
     */
    void enableRefundForUnavailability(UUID appointmentId);
    /**
     * The patient takes the refund offered after the doctor's absence: the appointment is cancelled and its paid fee
     * becomes owed, collected at the counter on a weekday after today or transferred to a bank account. A bank
     * transfer needs the email code from {@link #sendRefundBankCode}. Invalid input is IllegalArgumentException, a
     * booking that cannot be refunded IllegalStateException; a wrong code is BillingException REFUND_OTP_INVALID.
     */
    void requestRefundByPatient(UUID appointmentId, UUID actorAccountId, BillingRefundService.RefundChoice choice,
            String otpCode, String reason);
    /** Sends the patient the email code that confirms a refund bank account; returns the masked address. */
    String sendRefundBankCode(UUID appointmentId, UUID actorAccountId);
    /** How the appointment's fee is being refunded to its patient (the caller has checked access). */
    java.util.Optional<BillingRefundService.AppointmentRefund> findRefund(UUID appointmentId);
    /** The patient says whether the refund transfer for the appointment arrived. */
    void confirmRefundReceiptByPatient(UUID appointmentId, UUID actorAccountId, boolean received);
    Set<UUID> findUnavailabilityImpactedIds(List<UUID> appointmentIds);
    Set<UUID> findRefundEligibleIds(List<UUID> appointmentIds);

    class OccupiedBookingInterval {
        private final UUID appointmentId;
        private final Instant startsAt;
        private final Instant occupiedUntil;
        private final String status;
        private final String patientName;
        private final String serviceName;

        public OccupiedBookingInterval(Instant startsAt, Instant occupiedUntil) {
            this(null, startsAt, occupiedUntil, null, null, null);
        }

        public OccupiedBookingInterval(UUID appointmentId, Instant startsAt, Instant occupiedUntil, String status) {
            this(appointmentId, startsAt, occupiedUntil, status, null, null);
        }

        public OccupiedBookingInterval(UUID appointmentId, Instant startsAt, Instant occupiedUntil, String status,
                String patientName, String serviceName) {
            this.appointmentId = appointmentId;
            this.startsAt = startsAt;
            this.occupiedUntil = occupiedUntil;
            this.status = status;
            this.patientName = patientName;
            this.serviceName = serviceName;
        }

        public UUID appointmentId() { return appointmentId; }
        public Instant startsAt() { return startsAt; }
        public Instant occupiedUntil() { return occupiedUntil; }
        public String status() { return status; }
        public String patientName() { return patientName; }
        public String serviceName() { return serviceName; }
    }
}
