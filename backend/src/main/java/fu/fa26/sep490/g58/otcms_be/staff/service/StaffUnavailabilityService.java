package fu.fa26.sep490.g58.otcms_be.staff.service;

import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.ShiftUnavailabilityDtos;
import java.util.UUID;

public interface StaffUnavailabilityService {
    ShiftUnavailabilityDtos.RequestItem create(AuthenticatedAccount actor,
            ShiftUnavailabilityDtos.CreateRequest request);
    java.util.List<ShiftUnavailabilityDtos.RequestItem> listMine(AuthenticatedAccount actor);
    ShiftUnavailabilityDtos.RequestItem withdraw(AuthenticatedAccount actor, UUID requestId,
            ShiftUnavailabilityDtos.DecisionRequest request);
    ShiftUnavailabilityDtos.PageResponse listForAdmin(String status, int page, int size);
    ShiftUnavailabilityDtos.ImpactResponse impactForAdmin(UUID requestId);
    ShiftUnavailabilityDtos.RequestItem decideForAdmin(AuthenticatedAccount actor, UUID requestId,
            String decision, ShiftUnavailabilityDtos.DecisionRequest request);
}
