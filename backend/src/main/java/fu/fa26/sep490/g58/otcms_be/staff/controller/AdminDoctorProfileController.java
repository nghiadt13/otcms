package fu.fa26.sep490.g58.otcms_be.staff.controller;

import fu.fa26.sep490.g58.otcms_be.staff.service.AdminDoctorProfileService;
import fu.fa26.sep490.g58.otcms_be.staff.mapper.DoctorProfileMapper;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.request.DoctorProfileEditRequest;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.response.DoctorAdminResponse;
import fu.fa26.sep490.g58.otcms_be.auth.service.DoctorAccountTypeQueryService.DoctorAccountOption;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.validation.annotation.Validated;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/admin/doctor-profiles")
@PreAuthorize("hasAuthority('ROLE_ADMIN')")
@Validated
public class AdminDoctorProfileController {
    private final AdminDoctorProfileService service;
    private final DoctorProfileMapper mapper;
    public AdminDoctorProfileController(AdminDoctorProfileService service, DoctorProfileMapper mapper) {
        this.service = service; this.mapper = mapper;
    }
    public record Items<T>(List<T> items) { }
    public record PageItems<T>(List<T> items, int page, int size, long totalItems, int totalPages) { }

    @GetMapping
    public Items<DoctorAdminResponse> list() {
        return new Items<>(service.list().stream().map(mapper::toAdminResponse).toList());
    }
    @GetMapping("/page")
    public PageItems<DoctorAdminResponse> search(
            @RequestParam(required = false) @Size(max = 100) @Pattern(regexp = "[^\\u0000]*") String q,
            @RequestParam(required = false) Boolean active,
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "10") @Min(1) @Max(100) int size) {
        var result = service.search(q, active, PageRequest.of(page, size, Sort.by("displayName").ascending().and(Sort.by("id").ascending())));
        return new PageItems<>(result.getContent().stream().map(mapper::toAdminResponse).toList(),
                result.getNumber(), result.getSize(), result.getTotalElements(), result.getTotalPages());
    }
    @GetMapping("/eligible-accounts")
    public Items<DoctorAccountOption> eligibleAccounts() { return new Items<>(service.eligibleAccounts()); }

    @PutMapping("/{doctorId}")
    public DoctorAdminResponse update(@PathVariable UUID doctorId, @Valid @RequestBody DoctorProfileEditRequest request) {
        return mapper.toAdminResponse(service.update(doctorId, new AdminDoctorProfileService.ProfileEdit(request.fullName(),
                request.photoUrl(), request.workContact(), request.specialties(), request.qualifications(),
                request.biography(), request.consultationInformation())));
    }
}
