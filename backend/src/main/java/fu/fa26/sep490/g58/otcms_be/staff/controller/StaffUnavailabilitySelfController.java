package fu.fa26.sep490.g58.otcms_be.staff.controller;

import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.ShiftUnavailabilityDtos;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffUnavailabilityService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class StaffUnavailabilitySelfController {
    private final StaffUnavailabilityService unavailability;

    public StaffUnavailabilitySelfController(StaffUnavailabilityService unavailability) {
        this.unavailability = unavailability;
    }

    @GetMapping("/api/v1/me/shift-unavailability-requests")
    @PreAuthorize("hasAnyAuthority('ROLE_DOCTOR','ROLE_RECEPTIONIST','ROLE_LAB_TECHNICIAN','ROLE_IMAGING_TECHNICIAN')")
    public ShiftUnavailabilityDtos.MinePageResponse mine(
            @AuthenticationPrincipal AuthenticatedAccount actor,
            @RequestParam(required = false) String status,
            @PageableDefault(size = 5) Pageable pageable) {
        return unavailability.listMine(actor, status, pageable);
    }

    @PostMapping("/api/v1/me/shift-unavailability-requests")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyAuthority('ROLE_DOCTOR','ROLE_RECEPTIONIST','ROLE_LAB_TECHNICIAN','ROLE_IMAGING_TECHNICIAN')")
    public ShiftUnavailabilityDtos.RequestItem create(@AuthenticationPrincipal AuthenticatedAccount actor,
            @Valid @RequestBody ShiftUnavailabilityDtos.CreateRequest request) {
        return unavailability.create(actor, request);
    }

    @PostMapping("/api/v1/me/shift-unavailability-requests/{id}/withdraw")
    @PreAuthorize("hasAnyAuthority('ROLE_DOCTOR','ROLE_RECEPTIONIST','ROLE_LAB_TECHNICIAN','ROLE_IMAGING_TECHNICIAN')")
    public ShiftUnavailabilityDtos.RequestItem withdraw(@AuthenticationPrincipal AuthenticatedAccount actor,
            @PathVariable UUID id, @Valid @RequestBody ShiftUnavailabilityDtos.DecisionRequest request) {
        return unavailability.withdraw(actor, id, request);
    }

    public record Items(List<ShiftUnavailabilityDtos.RequestItem> items) { }
}
