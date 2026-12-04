package fu.fa26.sep490.g58.otcms_be.servicecatalog.controller;

import fu.fa26.sep490.g58.otcms_be.servicecatalog.mapper.ClinicServiceMapper;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.model.ClinicService;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.model.ClinicServiceType;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.model.dto.request.ServiceRequest;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.model.dto.response.ItemsResponse;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.model.dto.response.ServiceResponse;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.model.dto.response.PublicServiceResponse;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.model.dto.response.ServicePageResponse;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.service.ActivateClinicServiceService;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.service.CreateClinicServiceService;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.service.DeactivateClinicServiceService;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.service.GetClinicServiceCatalogService;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.service.UpdateClinicServiceService;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.common.web.CorrelationIdFilter;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import jakarta.servlet.http.HttpServletRequest;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.service.ManageDoctorServiceAssignmentsService;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.model.dto.request.DoctorAssignmentRequest;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.model.dto.response.DoctorAssignmentResponse;
import fu.fa26.sep490.g58.otcms_be.common.model.AdminMutationImpact;

@RestController
public class ClinicServiceController {
    private final fu.fa26.sep490.g58.otcms_be.servicecatalog.service.AuditClinicServiceMutation auditMutation;
    private final CreateClinicServiceService create;
    private final ActivateClinicServiceService activate;
    private final UpdateClinicServiceService update;
    private final DeactivateClinicServiceService deactivate;
    private final GetClinicServiceCatalogService catalog;
    private final ClinicServiceMapper mapper;
    private final ManageDoctorServiceAssignmentsService assignments;

    public ClinicServiceController(CreateClinicServiceService create, ActivateClinicServiceService activate, UpdateClinicServiceService update,
                                   DeactivateClinicServiceService deactivate, GetClinicServiceCatalogService catalog,
                                   ClinicServiceMapper mapper, ManageDoctorServiceAssignmentsService assignments,
                                   fu.fa26.sep490.g58.otcms_be.servicecatalog.service.AuditClinicServiceMutation auditMutation) {
        this.auditMutation=auditMutation;
        this.create = create; this.activate = activate; this.update = update; this.deactivate = deactivate;
        this.catalog = catalog; this.mapper = mapper; this.assignments = assignments;
    }

    @GetMapping("/api/v1/admin/clinic-services")
    @PreAuthorize("hasAuthority('ROLE_ADMIN')")
    public ItemsResponse adminCatalog() {
        return mapper.toItemsResponse(catalog.adminCatalog());
    }

    @GetMapping("/api/v1/admin/clinic-services/page")
    @PreAuthorize("hasAuthority('ROLE_ADMIN')")
    public ServicePageResponse adminCatalogPage(@RequestParam(defaultValue = "") String q,
            @RequestParam(required = false) Boolean active,
            @RequestParam(required = false) ClinicServiceType type,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        if (page < 0 || size < 1 || size > 100) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        // Same 200-character search cap as the web search box and the other admin lists.
        if (q != null && q.trim().length() > 200) {
            throw new fu.fa26.sep490.g58.otcms_be.servicecatalog.exception.ClinicServiceException("VALIDATION_FAILED");
        }
        var result = catalog.adminCatalogPage(q, active, type,
                PageRequest.of(page, size, Sort.by(Sort.Order.asc("name"), Sort.Order.asc("id"))));
        return new ServicePageResponse(result.getContent().stream().map(mapper::toResponse).toList(),
                result.getNumber(), result.getSize(), result.getTotalElements(), result.getTotalPages());
    }

    @GetMapping("/api/v1/clinic-services")
    public PublicServiceResponse.Catalog publicCatalog() {
        return new PublicServiceResponse.Catalog(catalog.publicCatalog().stream()
                .map(PublicServiceResponse::from).toList());
    }

    @GetMapping("/api/v1/admin/clinic-services/room-options")
    @PreAuthorize("hasAuthority('ROLE_ADMIN')")
    public ItemsResponse roomOptions(@RequestParam(required = false) ClinicServiceType type,
            @RequestParam(defaultValue = "false") boolean includeInactive) {
        return mapper.toItemsResponse(catalog.roomOptions(type, includeInactive));
    }

    @GetMapping("/api/v1/admin/clinic-services/{serviceId}")
    @PreAuthorize("hasAuthority('ROLE_ADMIN')")
    public ServiceResponse adminDetail(@PathVariable UUID serviceId) {
        return mapper.toResponse(catalog.getService(serviceId));
    }

    @GetMapping("/api/v1/staff/clinic-services")
    @PreAuthorize("hasAnyAuthority('ROLE_RECEPTIONIST', 'ROLE_DOCTOR')")
    public ItemsResponse staffCatalog() {
        return mapper.toItemsResponse(catalog.staffCatalog());
    }

    @PostMapping("/api/v1/admin/clinic-services")
    @PreAuthorize("hasAuthority('ROLE_ADMIN')")
    public ResponseEntity<ServiceResponse> create(@Valid @RequestBody ServiceRequest request,
            @AuthenticationPrincipal AuthenticatedAccount actor, HttpServletRequest http) {
        ClinicService service = auditMutation.execute("CREATED", actor, CorrelationIdFilter.current(http), () -> create.create(request.name(), request.description(), request.type(), request.price(),
                request.durationMinutes(), request.bufferMinutes(), request.onlineBookable(), request.modality(),
                request.patientNote(), request.indicators()));
        return ResponseEntity.status(HttpStatus.CREATED).body(mapper.toResponse(service));
    }

    @PutMapping("/api/v1/admin/clinic-services/{serviceId}")
    @PreAuthorize("hasAuthority('ROLE_ADMIN')")
    public ServiceResponse update(@PathVariable UUID serviceId, @Valid @RequestBody ServiceRequest request,
            @AuthenticationPrincipal AuthenticatedAccount actor, HttpServletRequest http) {
        // The service type is fixed after creation (it decides which orders and rooms use the service):
        // refuse a different type instead of silently ignoring it.
        if (request.type() != null && request.type() != catalog.getService(serviceId).type()) {
            throw new fu.fa26.sep490.g58.otcms_be.servicecatalog.exception.ClinicServiceException("SERVICE_REQUEST_INVALID");
        }
        return mapper.toResponse(auditMutation.execute("UPDATED", actor, CorrelationIdFilter.current(http),
                () -> update.update(serviceId, request.name(), request.description(), request.price(),
                        request.durationMinutes(), request.bufferMinutes(), request.onlineBookable(),
                        request.modality(), request.patientNote(), request.indicators())));
    }

    @DeleteMapping("/api/v1/admin/clinic-services/{serviceId}")
    @PreAuthorize("hasAuthority('ROLE_ADMIN')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deactivate(@PathVariable UUID serviceId, @AuthenticationPrincipal AuthenticatedAccount actor,
                           HttpServletRequest request) {
        deactivate.deactivate(serviceId, actor, CorrelationIdFilter.current(request));
    }

    @PostMapping("/api/v1/admin/clinic-services/{serviceId}/activation")
    @PreAuthorize("hasAuthority('ROLE_ADMIN')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void activate(@PathVariable UUID serviceId, @AuthenticationPrincipal AuthenticatedAccount actor,
            HttpServletRequest request) {
        activate.activate(serviceId, actor, CorrelationIdFilter.current(request));
    }

    @GetMapping("/api/v1/admin/clinic-services/{serviceId}/doctor-assignments")
    @PreAuthorize("hasAuthority('ROLE_ADMIN')")
    public java.util.Map<String, java.util.List<DoctorAssignmentResponse>> listAssignments(@PathVariable UUID serviceId) {
        return java.util.Map.of("items", assignments.list(serviceId));
    }

    @PostMapping("/api/v1/admin/clinic-services/{serviceId}/doctor-assignments")
    @PreAuthorize("hasAuthority('ROLE_ADMIN')")
    public ResponseEntity<DoctorAssignmentResponse> assignDoctor(@PathVariable UUID serviceId,
            @Valid @RequestBody DoctorAssignmentRequest request,
            @AuthenticationPrincipal AuthenticatedAccount actor, HttpServletRequest http) {
        var response = assignments.assign(serviceId, request.getDoctorProfileId(), actor,
                CorrelationIdFilter.current(http));
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @DeleteMapping("/api/v1/admin/clinic-services/{serviceId}/doctor-assignments/{assignmentId}")
    @PreAuthorize("hasAuthority('ROLE_ADMIN')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeDoctorAssignment(@PathVariable UUID serviceId, @PathVariable UUID assignmentId,
            @AuthenticationPrincipal AuthenticatedAccount actor, HttpServletRequest http) {
        assignments.remove(serviceId, assignmentId, actor, CorrelationIdFilter.current(http));
    }

    @GetMapping("/api/v1/admin/clinic-services/{serviceId}/doctor-assignments/{assignmentId}/impact")
    @PreAuthorize("hasAuthority('ROLE_ADMIN')")
    public AdminMutationImpact assignmentImpact(@PathVariable UUID serviceId, @PathVariable UUID assignmentId,
            @AuthenticationPrincipal AuthenticatedAccount actor) {
        return assignments.assessRemovalImpact(serviceId, assignmentId, actor);
    }

}

