package fu.fa26.sep490.g58.otcms_be.appointment.service;

import java.time.Instant;

public interface ClinicArrivalProofService {
    ArrivalProof issue();
    void validate(String proof, Instant now);

    /**
     * Validates the same signed clinic QR proof with a form-fill grace window (e.g. 5 minutes)
     * so walk-in guests can finish typing their name, phone, and service type after scanning.
     */
    default void validateForWalkInForm(String proof, Instant now) {
        validate(proof, now);
    }

    record ArrivalProof(String proof, Instant issuedAt, Instant expiresAt, long refreshAfterSeconds) { }
}
