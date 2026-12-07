package fu.fa26.sep490.g58.otcms_be.staff.controller;

import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.response.OwnStaffProfileResponse;
import fu.fa26.sep490.g58.otcms_be.staff.service.OwnStaffProfileService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class OwnStaffProfileController {
    private final OwnStaffProfileService profiles;

    public OwnStaffProfileController(OwnStaffProfileService profiles) { this.profiles = profiles; }

    @GetMapping("/api/v1/me/staff-profile")
    @PreAuthorize("hasAnyAuthority('ROLE_RECEPTIONIST', 'ROLE_IMAGING_TECHNICIAN', 'ROLE_LAB_TECHNICIAN', 'ROLE_DOCTOR')")
    public Response ownProfile(@AuthenticationPrincipal AuthenticatedAccount actor) {
        return new Response(profiles.find(actor).orElse(null));
    }

    public record Response(OwnStaffProfileResponse profile) { }
}
