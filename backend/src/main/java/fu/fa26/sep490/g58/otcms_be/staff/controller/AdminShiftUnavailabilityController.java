package fu.fa26.sep490.g58.otcms_be.staff.controller;

import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.ShiftUnavailabilityDtos;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffUnavailabilityService;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@PreAuthorize("hasAnyAuthority('ROLE_ADMIN','ROLE_OWNER')")
public class AdminShiftUnavailabilityController {
    private final StaffUnavailabilityService unavailability;

    public AdminShiftUnavailabilityController(StaffUnavailabilityService unavailability) {
        this.unavailability = unavailability;
    }

    @GetMapping("/api/v1/admin/shift-unavailability-requests")
    public ShiftUnavailabilityDtos.PageResponse list(@RequestParam(defaultValue = "PENDING") String status,
            @RequestParam(required = false) String q, @RequestParam(required = false) String role,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "25") int size) {
        return unavailability.listForAdmin(status, q, role, page, size);
    }

    @GetMapping("/api/v1/admin/shift-unavailability-requests/counts")
    public ShiftUnavailabilityDtos.StatusCounts counts() {
        return unavailability.countsForAdmin();
    }

    @GetMapping("/api/v1/admin/shift-unavailability-requests/{id}/impact")
    public ShiftUnavailabilityDtos.ImpactResponse impact(@PathVariable UUID id) {
        return unavailability.impactForAdmin(id);
    }

    @PostMapping("/api/v1/admin/shift-unavailability-requests/{id}/decision")
    public ShiftUnavailabilityDtos.RequestItem decide(@AuthenticationPrincipal AuthenticatedAccount actor,
            @PathVariable UUID id, @RequestParam String decision,
            @Valid @RequestBody ShiftUnavailabilityDtos.DecisionRequest request) {
        return unavailability.decideForAdmin(actor, id, decision, request);
    }
}
