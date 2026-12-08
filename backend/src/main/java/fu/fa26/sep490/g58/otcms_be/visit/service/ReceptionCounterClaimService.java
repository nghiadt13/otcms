package fu.fa26.sep490.g58.otcms_be.visit.service;

import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.ReceptionCounterClaimDtos.ActiveClaim;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.ReceptionCounterClaimDtos.ClaimResult;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.ReceptionCounterClaimDtos.CounterClaimsStateResponse;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

public interface ReceptionCounterClaimService {
    CounterClaimsStateResponse getState(AuthenticatedAccount actor);

    Optional<ActiveClaim> claimNext(AuthenticatedAccount actor, List<UUID> candidateAppointmentIds);

    ClaimResult claimSpecific(AuthenticatedAccount actor, UUID appointmentId);

    void release(AuthenticatedAccount actor, UUID appointmentId);

    /** Returns active counter holder labels keyed by appointmentId for non-expired counter claims. */
    Map<UUID, String> activeCounterLabels(Collection<UUID> appointmentIds);
}
