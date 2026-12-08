package fu.fa26.sep490.g58.otcms_be.visit.model.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class ReceptionCounterClaimDtos {
    private ReceptionCounterClaimDtos() {}

    public record ActiveClaim(
            UUID appointmentId,
            UUID claimedByAccountId,
            String holderLabel,
            Instant expiresAt) {}

    public record CounterClaimsStateResponse(
            UUID currentAccountId,
            String assignedCounterLabel,
            List<ActiveClaim> claims,
            boolean onActiveShift) {
        public CounterClaimsStateResponse(
                UUID currentAccountId,
                String assignedCounterLabel,
                List<ActiveClaim> claims) {
            this(currentAccountId, assignedCounterLabel, claims, true);
        }
    }

    public record ClaimNextRequest(List<UUID> candidateAppointmentIds) {}

    public record ClaimResult(
            boolean claimed,
            ActiveClaim claim,
            String conflictMessage) {}
}
