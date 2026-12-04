package fu.fa26.sep490.g58.otcms_be.staff.controller;

import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.ShiftTemplateDtos;
import fu.fa26.sep490.g58.otcms_be.staff.service.ShiftTemplateService;
import java.util.List;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/admin/shift-templates")
@PreAuthorize("hasAuthority('ROLE_ADMIN')")
public class ShiftTemplateAdminController {
    private final ShiftTemplateService service;
    public ShiftTemplateAdminController(ShiftTemplateService service) { this.service = service; }
    public record Items(List<ShiftTemplateDtos.Response> items) { }
    @GetMapping public Items list() { return new Items(service.list()); }
    @PutMapping("/{id}") public ShiftTemplateDtos.Response update(@PathVariable UUID id,
            @RequestBody ShiftTemplateDtos.Update request, @AuthenticationPrincipal AuthenticatedAccount actor) {
        return service.update(id, request, actor.accountId());
    }
}
