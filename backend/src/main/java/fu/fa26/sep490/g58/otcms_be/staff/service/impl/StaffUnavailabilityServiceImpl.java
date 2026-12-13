package fu.fa26.sep490.g58.otcms_be.staff.service.impl;

import fu.fa26.sep490.g58.otcms_be.adminrequest.exception.AdminRequestOperationException;
import fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestDraft;
import fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestStatus;
import fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestType;
import fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestView;
import fu.fa26.sep490.g58.otcms_be.adminrequest.service.AdminRequestService;
import fu.fa26.sep490.g58.otcms_be.appointment.service.AppointmentMutationImpactService;
import fu.fa26.sep490.g58.otcms_be.auth.service.StaffAccountDirectory;
import fu.fa26.sep490.g58.otcms_be.common.audit.AuditEntry;
import fu.fa26.sep490.g58.otcms_be.common.audit.AuditLogWriter;
import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.common.service.CoordinationGuardService;
import fu.fa26.sep490.g58.otcms_be.notification.model.NotificationMessages;
import fu.fa26.sep490.g58.otcms_be.notification.service.NotificationPublisher;
import fu.fa26.sep490.g58.otcms_be.staff.exception.StaffProfileException;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.ShiftUnavailabilityDtos;
import fu.fa26.sep490.g58.otcms_be.staff.model.entity.StaffProfileJpaEntity;
import fu.fa26.sep490.g58.otcms_be.staff.repository.StaffProfileRepository;
import fu.fa26.sep490.g58.otcms_be.staff.repository.StaffShiftAdminRepository;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffUnavailabilityService;
import fu.fa26.sep490.g58.otcms_be.visit.service.VisitMutationImpactService;
import java.time.Clock;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class StaffUnavailabilityServiceImpl implements StaffUnavailabilityService {
    private final AdminRequestService requests;
    private final StaffProfileRepository profiles;
    private final StaffAccountDirectory accounts;
    private final StaffShiftAdminRepository shifts;
    private final AppointmentMutationImpactService appointments;
    private final VisitMutationImpactService visits;
    private final CoordinationGuardService coordination;
    private final AuditLogWriter audit;
    private final NotificationPublisher notifications;
    private final Clock clock;

    public StaffUnavailabilityServiceImpl(AdminRequestService requests, StaffProfileRepository profiles,
            StaffAccountDirectory accounts,
            StaffShiftAdminRepository shifts, AppointmentMutationImpactService appointments,
            VisitMutationImpactService visits, CoordinationGuardService coordination,
            AuditLogWriter audit, NotificationPublisher notifications, Clock clock) {
        this.requests = requests;
        this.profiles = profiles;
        this.accounts = accounts;
        this.shifts = shifts;
        this.appointments = appointments;
        this.visits = visits;
        this.coordination = coordination;
        this.audit = audit;
        this.notifications = notifications;
        this.clock = clock;
    }

    @Override
    @Transactional
    public ShiftUnavailabilityDtos.RequestItem create(AuthenticatedAccount actor,
            ShiftUnavailabilityDtos.CreateRequest request) {
        requireStaff(actor);
        if (request == null || request.startsAt() == null || request.endsAt() == null
                || !request.startsAt().isBefore(request.endsAt()) || request.startsAt().isBefore(clock.instant())
                || request.reason() == null || request.reason().isBlank() || request.reason().trim().length() > 1000
                || request.reason().indexOf('\0') >= 0) throw invalid();
        coordination.acquire();
        StaffProfileJpaEntity profile = ownActiveProfile(actor);
        Instant now = clock.instant();
        AdminRequestView created;
        try {
            created = requests.create(new AdminRequestDraft(AdminRequestType.SHIFT_UNAVAILABILITY,
                    actor.accountId(), request.reason().trim(), null, profile.id(), request.startsAt(),
                    request.endsAt(), now));
        } catch (AdminRequestOperationException conflict) {
            throw mapRequestFailure(conflict);
        }
        auditState("SHIFT_UNAVAILABILITY_REQUESTED", created, actor.accountId(), null, "PENDING", null);
        publishToApprovers(NotificationMessages.shiftUnavailabilitySubmitted(created.id()), created, "SUBMITTED");
        return item(created, profile.displayName(), actor.accountRole().name());
    }

    @Override
    @Transactional(readOnly = true)
    public List<ShiftUnavailabilityDtos.RequestItem> listMine(AuthenticatedAccount actor) {
        requireStaff(actor);
        StaffProfileJpaEntity profile = ownActiveProfile(actor);
        return requests.findShiftRequestsForStaff(profile.id()).stream()
                .map(request -> item(request, profile.displayName(), actor.accountRole().name())).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public ShiftUnavailabilityDtos.MinePageResponse listMine(AuthenticatedAccount actor, String status,
            org.springframework.data.domain.Pageable pageable) {
        requireStaff(actor);
        if (pageable == null || pageable.getPageNumber() < 0 || pageable.getPageSize() < 1
                || pageable.getPageSize() > 100) {
            throw invalid();
        }
        AdminRequestStatus selected = parseOptionalStatus(status);
        StaffProfileJpaEntity profile = ownActiveProfile(actor);
        Page<AdminRequestView> result = requests.findShiftRequestsForStaff(profile.id(), selected, pageable);
        List<ShiftUnavailabilityDtos.RequestItem> items = result.getContent().stream()
                .map(request -> item(request, profile.displayName(), actor.accountRole().name()))
                .toList();
        var rawCounts = requests.countShiftRequestsForStaff(profile.id());
        var counts = new ShiftUnavailabilityDtos.StatusCounts(
                rawCounts.getOrDefault(AdminRequestStatus.PENDING, 0L),
                rawCounts.getOrDefault(AdminRequestStatus.APPROVED, 0L),
                rawCounts.getOrDefault(AdminRequestStatus.REJECTED, 0L),
                rawCounts.getOrDefault(AdminRequestStatus.WITHDRAWN, 0L));
        return new ShiftUnavailabilityDtos.MinePageResponse(items, result.getNumber(), result.getSize(),
                result.getTotalElements(), result.getTotalPages(), counts);
    }

    @Override
    @Transactional
    public ShiftUnavailabilityDtos.RequestItem withdraw(AuthenticatedAccount actor, UUID requestId,
            ShiftUnavailabilityDtos.DecisionRequest body) {
        requireStaff(actor);
        if (requestId == null || body == null || body.version() < 0) throw invalid();
        coordination.acquire();
        StaffProfileJpaEntity profile = ownActiveProfile(actor);
        AdminRequestView pending = requests.findShiftRequest(requestId)
                .orElseThrow(StaffUnavailabilityServiceImpl::notFound);
        if (!pending.staffProfileId().equals(profile.id()) || !pending.requestedByAccountId().equals(actor.accountId())) {
            throw new StaffProfileException("STAFF_UNAVAILABILITY_REQUEST_FORBIDDEN");
        }
        AdminRequestView withdrawn = resolve(pending, body.version(), AdminRequestStatus.WITHDRAWN,
                actor.accountId(), body.note());
        auditState("SHIFT_UNAVAILABILITY_WITHDRAWN", withdrawn, actor.accountId(), "PENDING", "WITHDRAWN", body.note());
        publishToApprovers(NotificationMessages.shiftUnavailabilityWithdrawn(withdrawn.id()), withdrawn, "WITHDRAWN");
        return item(withdrawn, profile.displayName(), actor.accountRole().name());
    }

    @Override
    @Transactional(readOnly = true)
    public ShiftUnavailabilityDtos.PageResponse listForAdmin(String status, String query, String role, int page,
            int size) {
        AdminRequestStatus selected = parseStatus(status);
        if (page < 0 || size < 1 || size > 100) throw invalid();
        String needle = query == null ? "" : query.trim().toLowerCase(java.util.Locale.ROOT);
        String roleFilter = role == null || role.isBlank() ? null : role.trim();
        if (needle.length() > 100 || (roleFilter != null && roleFilter.length() > 64)) throw invalid();
        if (needle.isEmpty() && roleFilter == null) {
            Page<AdminRequestView> result;
            try {
                result = requests.findShiftRequests(selected, page, size);
            } catch (AdminRequestOperationException ex) {
                throw invalid();
            }
            List<ShiftUnavailabilityDtos.RequestItem> items = toItems(result.getContent());
            return new ShiftUnavailabilityDtos.PageResponse(items, page, size, result.getTotalElements(),
                    result.getTotalPages());
        }
        // Có tìm kiếm/lọc vai trò: tên và vai trò nằm ở feature staff nên lọc tại đây (số yêu cầu theo trạng thái nhỏ).
        List<ShiftUnavailabilityDtos.RequestItem> matched = toItems(requests.findAllShiftRequests(selected)).stream()
                .filter(item -> needle.isEmpty() || item.staffName().toLowerCase(java.util.Locale.ROOT).contains(needle))
                .filter(item -> roleFilter == null || roleFilter.equals(item.staffRole()))
                .toList();
        int from = Math.min(page * size, matched.size());
        int to = Math.min(from + size, matched.size());
        int totalPages = (int) Math.ceil(matched.size() / (double) size);
        return new ShiftUnavailabilityDtos.PageResponse(matched.subList(from, to), page, size, matched.size(),
                totalPages);
    }

    @Override
    @Transactional(readOnly = true)
    public ShiftUnavailabilityDtos.StatusCounts countsForAdmin() {
        var counts = requests.countShiftRequestsByStatus();
        return new ShiftUnavailabilityDtos.StatusCounts(
                counts.getOrDefault(AdminRequestStatus.PENDING, 0L),
                counts.getOrDefault(AdminRequestStatus.APPROVED, 0L),
                counts.getOrDefault(AdminRequestStatus.REJECTED, 0L),
                counts.getOrDefault(AdminRequestStatus.WITHDRAWN, 0L));
    }

    private List<ShiftUnavailabilityDtos.RequestItem> toItems(List<AdminRequestView> views) {
        Map<UUID, StaffProfileJpaEntity> profilesById = profileMap(views.stream()
                .map(AdminRequestView::staffProfileId).toList());
        List<UUID> accountIds = profilesById.values().stream().filter(profile -> !profile.isDoctor())
                .map(StaffProfileJpaEntity::accountId).distinct().toList();
        Map<UUID, String> rolesByAccount = accountIds.isEmpty() ? Map.of() : accounts.activeStaff(accountIds).stream()
                .collect(java.util.stream.Collectors.toMap(StaffAccountDirectory.Entry::id,
                        entry -> entry.role().name(), (first, ignored) -> first));
        return views.stream().map(request -> {
            StaffProfileJpaEntity profile = profilesById.get(request.staffProfileId());
            return item(request, profile == null ? "Nhân viên không còn hoạt động" : profile.displayName(),
                    profile == null ? null : (profile.isDoctor() ? "DOCTOR" : rolesByAccount.get(profile.accountId())));
        }).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public ShiftUnavailabilityDtos.ImpactResponse impactForAdmin(UUID requestId) {
        AdminRequestView request = shiftRequest(requestId);
        StaffProfileJpaEntity profile = profiles.findById(request.staffProfileId()).orElse(null);
        List<ShiftUnavailabilityDtos.ShiftImpact> impactedShifts = shifts.findStaffShiftsOverlapping(
                        request.staffProfileId(), request.startsAt(), request.endsAt()).stream()
                .map(shift -> new ShiftUnavailabilityDtos.ShiftImpact(shift.getId().toString(), shift.getStartsAt(),
                        shift.getEndsAt(), shift.getDisplayLabel()))
                .toList();
        List<ShiftUnavailabilityDtos.AppointmentImpact> impactedAppointments = List.of();
        long activeCareCount = 0;
        if (profile != null && profile.isDoctor()) {
            impactedAppointments = appointments.findProtectedBookingIntervals(profile.id(), request.startsAt(),
                            request.endsAt()).stream()
                    .map(interval -> new ShiftUnavailabilityDtos.AppointmentImpact(
                            interval.appointmentId().toString(), interval.status(),
                            interval.startsAt(), interval.occupiedUntil(),
                            interval.patientName(), interval.serviceName())).toList();
            activeCareCount = visits.countActiveCareOverlapping(profile.id(), request.startsAt(), request.endsAt());
        }
        boolean hasCheckedIn = impactedAppointments.stream()
                .anyMatch(appointment -> "CHECKED_IN".equals(appointment.status()));
        boolean canApprove = activeCareCount == 0 && !hasCheckedIn;
        String role = profile == null ? null : profile.isDoctor() ? "DOCTOR" : activeRole(profile);
        return new ShiftUnavailabilityDtos.ImpactResponse(item(request,
                profile == null ? "Nhân viên không còn hoạt động" : profile.displayName(), role),
                impactedShifts, impactedAppointments, activeCareCount, canApprove);
    }

    @Override
    @Transactional
    public ShiftUnavailabilityDtos.RequestItem decideForAdmin(AuthenticatedAccount actor, UUID requestId,
            String decision, ShiftUnavailabilityDtos.DecisionRequest body) {
        if (actor == null || (actor.accountRole() != AccountRole.ADMIN && actor.accountRole() != AccountRole.OWNER)) {
            throw new StaffProfileException("ACCESS_DENIED");
        }
        if (requestId == null || body == null || body.version() < 0 || body.note() != null && body.note().length() > 1000) {
            throw invalid();
        }
        AdminRequestStatus target = switch (decision == null ? "" : decision) {
            case "APPROVE" -> AdminRequestStatus.APPROVED;
            case "REJECT" -> AdminRequestStatus.REJECTED;
            default -> throw invalid();
        };
        if (target == AdminRequestStatus.REJECTED && (body.note() == null || body.note().isBlank())) throw invalid();
        coordination.acquire();
        AdminRequestView pending = shiftRequest(requestId);
        ShiftUnavailabilityDtos.ImpactResponse impact = null;
        if (target == AdminRequestStatus.APPROVED) {
            impact = impactForAdmin(requestId);
            if (!impact.canApprove()) throw new StaffProfileException("STAFF_UNAVAILABILITY_IMPACT_CONFLICT");
        }
        AdminRequestView decided = resolve(pending, body.version(), target, actor.accountId(), body.note());
        StaffProfileJpaEntity profile = profiles.findById(decided.staffProfileId()).orElse(null);
        if (target == AdminRequestStatus.APPROVED && impact != null && !impact.appointments().isEmpty()) {
            List<UUID> impactedIds = impact.appointments().stream()
                    .map(a -> UUID.fromString(a.appointmentId()))
                    .toList();
            String doctorName = profile == null ? null : profile.displayName();
            appointments.markImpactedByUnavailability(impactedIds, decided.id(), doctorName);
        }
        auditState(target == AdminRequestStatus.APPROVED ? "SHIFT_UNAVAILABILITY_APPROVED"
                        : "SHIFT_UNAVAILABILITY_REJECTED",
                decided, actor.accountId(), "PENDING", target.name(), body.note());
        notifications.publishOnce(decided.requestedByAccountId(),
                target == AdminRequestStatus.APPROVED
                        ? NotificationMessages.shiftUnavailabilityApproved(decided.id())
                        : NotificationMessages.shiftUnavailabilityRejected(decided.id()),
                eventKey(decided, target.name()));
        return item(decided, profile == null ? "Nhân viên không còn hoạt động" : profile.displayName(),
                profile == null ? null : profile.isDoctor() ? "DOCTOR" : activeRole(profile));
    }

    private AdminRequestView resolve(AdminRequestView pending, long version, AdminRequestStatus status,
            UUID actorId, String note) {
        try {
            return requests.resolve(pending.id(), version, status, actorId, clean(note), clock.instant());
        } catch (AdminRequestOperationException conflict) {
            throw mapRequestFailure(conflict);
        }
    }

    private AdminRequestView shiftRequest(UUID requestId) {
        if (requestId == null) throw invalid();
        return requests.findShiftRequest(requestId).orElseThrow(StaffUnavailabilityServiceImpl::notFound);
    }

    private StaffProfileJpaEntity ownActiveProfile(AuthenticatedAccount actor) {
        var active = shifts.findActiveStaffOption(actor.accountId())
                .orElseThrow(() -> new StaffProfileException("STAFF_PROFILE_NOT_FOUND"));
        if (!active.getAccountType().equals(actor.accountRole().name())) {
            throw new StaffProfileException("STAFF_PROFILE_NOT_FOUND");
        }
        return profiles.findById(active.getId()).orElseThrow(() -> new StaffProfileException("STAFF_PROFILE_NOT_FOUND"));
    }

    private Map<UUID, StaffProfileJpaEntity> profileMap(List<UUID> ids) {
        Map<UUID, StaffProfileJpaEntity> result = new HashMap<>();
        profiles.findAllById(ids.stream().distinct().toList()).forEach(profile -> result.put(profile.id(), profile));
        return result;
    }

    private String activeRole(StaffProfileJpaEntity profile) {
        return shifts.findActiveStaffOption(profile.accountId()).map(StaffShiftAdminRepository.StaffOptionRow::getAccountType)
                .orElse(null);
    }

    private void auditState(String action, AdminRequestView request, UUID actorId, String before, String after, String note) {
        Map<String, Object> metadata = new HashMap<>();
        metadata.put("staffProfileId", request.staffProfileId().toString());
        metadata.put("startsAt", request.startsAt().toString());
        metadata.put("endsAt", request.endsAt().toString());
        metadata.put("note", clean(note));
        audit.recordIfAbsent(AuditEntry.builder("admin_requests", "SCHEDULING", action, "ADMIN_REQUEST")
                .entityId(request.id()).recordLabel(request.id().toString()).actorAccountId(actorId)
                .actorType("ACCOUNT").beforeState(before == null ? Map.of() : Map.of("status", before))
                .afterState(Map.of("status", after)).metadata(metadata).occurredAt(clock.instant())
                .dedupKey("shift-request:" + request.id() + ":" + action).build());
    }

    private void publishToApprovers(fu.fa26.sep490.g58.otcms_be.notification.model.NotificationMessage message,
            AdminRequestView request, String event) {
        String key = eventKey(request, event);
        notifications.publishToRoleOnce(AccountRole.ADMIN, message, key);
        notifications.publishToRoleOnce(AccountRole.OWNER, message, key);
    }

    private static String eventKey(AdminRequestView request, String event) {
        return "admin-request:" + request.id() + ":" + event;
    }

    private static ShiftUnavailabilityDtos.RequestItem item(AdminRequestView request, String name, String role) {
        return new ShiftUnavailabilityDtos.RequestItem(request.id().toString(), request.status().name(),
                request.requestNote(), request.staffProfileId().toString(), name, role, request.startsAt(),
                request.endsAt(), request.createdAt(), request.resolvedAt(), request.resolutionNote(), request.version());
    }

    private static AdminRequestStatus parseStatus(String value) {
        try {
            return AdminRequestStatus.valueOf(value == null || value.isBlank() ? "PENDING" : value);
        } catch (IllegalArgumentException ex) {
            throw invalid();
        }
    }

    private static AdminRequestStatus parseOptionalStatus(String value) {
        if (value == null || value.isBlank() || "ALL".equalsIgnoreCase(value.trim())) return null;
        try {
            return AdminRequestStatus.valueOf(value.trim());
        } catch (IllegalArgumentException ex) {
            throw invalid();
        }
    }

    private static StaffProfileException mapRequestFailure(AdminRequestOperationException ex) {
        return switch (ex.getMessage()) {
            case "REQUEST_NOT_FOUND" -> new StaffProfileException("STAFF_UNAVAILABILITY_REQUEST_NOT_FOUND");
            case "REQUEST_VERSION_CONFLICT", "REQUEST_STATE_CONFLICT" ->
                    new StaffProfileException("STAFF_UNAVAILABILITY_REQUEST_VERSION_CONFLICT");
            case "REQUEST_CONFLICT" -> new StaffProfileException("STAFF_UNAVAILABILITY_REQUEST_CONFLICT");
            default -> invalid();
        };
    }

    private static void requireStaff(AuthenticatedAccount actor) {
        if (actor == null || (actor.accountRole() != AccountRole.DOCTOR
                && actor.accountRole() != AccountRole.RECEPTIONIST
                && actor.accountRole() != AccountRole.LAB_TECHNICIAN
                && actor.accountRole() != AccountRole.IMAGING_TECHNICIAN)) {
            throw new StaffProfileException("ACCESS_DENIED");
        }
    }

    private static StaffProfileException invalid() {
        return new StaffProfileException("STAFF_UNAVAILABILITY_REQUEST_INVALID");
    }

    private static StaffProfileException notFound() {
        return new StaffProfileException("STAFF_UNAVAILABILITY_REQUEST_NOT_FOUND");
    }

    private static String clean(String note) {
        if (note == null || note.isBlank()) return null;
        return note.trim();
    }
}
