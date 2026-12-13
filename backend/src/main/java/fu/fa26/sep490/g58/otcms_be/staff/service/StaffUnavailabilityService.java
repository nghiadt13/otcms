package fu.fa26.sep490.g58.otcms_be.staff.service;

import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.ShiftUnavailabilityDtos;
import java.util.UUID;

public interface StaffUnavailabilityService {
    ShiftUnavailabilityDtos.RequestItem create(AuthenticatedAccount actor,
            ShiftUnavailabilityDtos.CreateRequest request);
    java.util.List<ShiftUnavailabilityDtos.RequestItem> listMine(AuthenticatedAccount actor);
    ShiftUnavailabilityDtos.MinePageResponse listMine(AuthenticatedAccount actor, String status,
            org.springframework.data.domain.Pageable pageable);
    ShiftUnavailabilityDtos.RequestItem withdraw(AuthenticatedAccount actor, UUID requestId,
            ShiftUnavailabilityDtos.DecisionRequest request);
    ShiftUnavailabilityDtos.PageResponse listForAdmin(String status, String query, String role, int page, int size);
    ShiftUnavailabilityDtos.StatusCounts countsForAdmin();
    ShiftUnavailabilityDtos.ImpactResponse impactForAdmin(UUID requestId);
    ShiftUnavailabilityDtos.RequestItem decideForAdmin(AuthenticatedAccount actor, UUID requestId,
            String decision, ShiftUnavailabilityDtos.DecisionRequest request);
}
