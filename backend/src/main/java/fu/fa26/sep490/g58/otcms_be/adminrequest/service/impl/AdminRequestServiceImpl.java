package fu.fa26.sep490.g58.otcms_be.adminrequest.service.impl;

import fu.fa26.sep490.g58.otcms_be.adminrequest.exception.AdminRequestOperationException;
import fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestDraft;
import fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestInterval;
import fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestStatus;
import fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestType;
import fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestView;
import fu.fa26.sep490.g58.otcms_be.adminrequest.model.entity.AdminRequestJpaEntity;
import fu.fa26.sep490.g58.otcms_be.adminrequest.repository.AdminRequestRepository;
import fu.fa26.sep490.g58.otcms_be.adminrequest.service.AdminRequestService;
import java.time.Instant;
import java.util.Collection;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AdminRequestServiceImpl implements AdminRequestService {
    private static final int MAX_PAGE_SIZE = 100;
    private final AdminRequestRepository requests;

    public AdminRequestServiceImpl(AdminRequestRepository requests) {
        this.requests = requests;
    }

    @Override
    @Transactional
    public AdminRequestView create(AdminRequestDraft draft) {
        validateDraft(draft);
        try {
            return view(requests.save(AdminRequestJpaEntity.create(UUID.randomUUID(), draft)));
        } catch (DataIntegrityViolationException conflict) {
            throw new AdminRequestOperationException("REQUEST_CONFLICT", conflict);
        }
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<AdminRequestView> pendingRefundApproval(UUID invoiceItemId) {
        if (invoiceItemId == null) throw invalid();
        return requests.findFirstByRequestTypeAndInvoiceItemIdAndStatusOrderByCreatedAtDescIdDesc(
                AdminRequestType.REFUND_APPROVAL, invoiceItemId, AdminRequestStatus.PENDING).map(AdminRequestServiceImpl::view);
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<AdminRequestView> latestRefundApproval(UUID invoiceItemId) {
        if (invoiceItemId == null) throw invalid();
        return requests.findFirstByRequestTypeAndInvoiceItemIdOrderByCreatedAtDescIdDesc(
                AdminRequestType.REFUND_APPROVAL, invoiceItemId).map(AdminRequestServiceImpl::view);
    }

    @Override
    @Transactional(readOnly = true)
    public List<AdminRequestView> refundApprovalsForItems(Collection<UUID> invoiceItemIds) {
        if (invoiceItemIds == null || invoiceItemIds.isEmpty()) return List.of();
        if (invoiceItemIds.stream().anyMatch(id -> id == null)) throw invalid();
        Map<UUID, AdminRequestView> latestByItem = new LinkedHashMap<>();
        requests.findAllByRequestTypeAndInvoiceItemIdInAndStatusInOrderByCreatedAtDescIdDesc(
                AdminRequestType.REFUND_APPROVAL, invoiceItemIds.stream().distinct().toList(),
                List.of(AdminRequestStatus.PENDING, AdminRequestStatus.APPROVED))
                .forEach(entity -> latestByItem.putIfAbsent(entity.invoiceItemId(), view(entity)));
        return List.copyOf(latestByItem.values());
    }

    @Override
    @Transactional(readOnly = true)
    public List<UUID> refundItemIdsWithPendingRequest() {
        return requests.findAllByRequestTypeAndStatusOrderByCreatedAtAscIdAsc(
                        AdminRequestType.REFUND_APPROVAL, AdminRequestStatus.PENDING)
                .stream().map(AdminRequestJpaEntity::invoiceItemId).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<UUID> refundItemIdsWithApprovedRequest() {
        return requests.findAllByRequestTypeAndStatusOrderByCreatedAtAscIdAsc(
                        AdminRequestType.REFUND_APPROVAL, AdminRequestStatus.APPROVED)
                .stream().map(AdminRequestJpaEntity::invoiceItemId).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<AdminRequestView> findRequest(UUID requestId) {
        if (requestId == null) throw invalid();
        return requests.findById(requestId).map(AdminRequestServiceImpl::view);
    }

    @Override
    @Transactional(readOnly = true)
    public List<AdminRequestView> findRequests(Collection<UUID> requestIds) {
        if (requestIds == null || requestIds.isEmpty()) return List.of();
        if (requestIds.stream().anyMatch(id -> id == null)) throw invalid();
        return requests.findAllById(requestIds.stream().distinct().toList()).stream()
                .map(AdminRequestServiceImpl::view).toList();
    }

    @Override
    @Transactional
    public AdminRequestView resolve(UUID requestId, long expectedVersion, AdminRequestStatus target,
            UUID actorAccountId, String note, Instant now) {
        if (requestId == null || expectedVersion < 0 || actorAccountId == null || now == null
                || (target != AdminRequestStatus.APPROVED && target != AdminRequestStatus.REJECTED
                    && target != AdminRequestStatus.WITHDRAWN)) throw invalid();
        AdminRequestJpaEntity entity = requests.lockById(requestId)
                .orElseThrow(() -> new AdminRequestOperationException("REQUEST_NOT_FOUND"));
        if (entity.version() != expectedVersion) throw new AdminRequestOperationException("REQUEST_VERSION_CONFLICT");
        try {
            entity.resolve(target, actorAccountId, now, clean(note));
            return view(requests.saveAndFlush(entity));
        } catch (DataIntegrityViolationException conflict) {
            throw new AdminRequestOperationException("REQUEST_CONFLICT", conflict);
        } catch (IllegalStateException conflict) {
            throw new AdminRequestOperationException("REQUEST_STATE_CONFLICT", conflict);
        }
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<AdminRequestView> findShiftRequest(UUID requestId) {
        if (requestId == null) throw invalid();
        return requests.findById(requestId).filter(row -> row.requestType() == AdminRequestType.SHIFT_UNAVAILABILITY)
                .map(AdminRequestServiceImpl::view);
    }

    @Override
    @Transactional(readOnly = true)
    public Page<AdminRequestView> findShiftRequests(AdminRequestStatus status, int page, int size) {
        if (status == null || page < 0 || size < 1 || size > MAX_PAGE_SIZE) throw invalid();
        return requests.findAllByRequestTypeAndStatusOrderByCreatedAtDescIdDesc(
                        AdminRequestType.SHIFT_UNAVAILABILITY, status, PageRequest.of(page, size))
                .map(AdminRequestServiceImpl::view);
    }

    @Override
    @Transactional(readOnly = true)
    public List<AdminRequestView> findAllShiftRequests(AdminRequestStatus status) {
        if (status == null) throw invalid();
        return requests.findAllByRequestTypeAndStatusOrderByCreatedAtDescIdDesc(
                AdminRequestType.SHIFT_UNAVAILABILITY, status).stream().map(AdminRequestServiceImpl::view).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public java.util.Map<AdminRequestStatus, Long> countShiftRequestsByStatus() {
        var counts = new java.util.EnumMap<AdminRequestStatus, Long>(AdminRequestStatus.class);
        for (AdminRequestStatus status : AdminRequestStatus.values()) {
            counts.put(status, requests.countByRequestTypeAndStatus(AdminRequestType.SHIFT_UNAVAILABILITY, status));
        }
        return counts;
    }

    @Override
    @Transactional(readOnly = true)
    public List<AdminRequestView> findShiftRequestsForStaff(UUID staffProfileId) {
        if (staffProfileId == null) throw invalid();
        return requests.findAllByRequestTypeAndStaffProfileIdOrderByStartsAtAscCreatedAtDesc(
                        AdminRequestType.SHIFT_UNAVAILABILITY, staffProfileId)
                .stream().map(AdminRequestServiceImpl::view).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public Page<AdminRequestView> findShiftRequestsForStaff(UUID staffProfileId, AdminRequestStatus status,
            org.springframework.data.domain.Pageable pageable) {
        if (staffProfileId == null || pageable == null) throw invalid();
        return requests.findShiftRequestsForStaffPaged(
                AdminRequestType.SHIFT_UNAVAILABILITY, staffProfileId, status, pageable)
                .map(AdminRequestServiceImpl::view);
    }

    @Override
    @Transactional(readOnly = true)
    public java.util.Map<AdminRequestStatus, Long> countShiftRequestsForStaff(UUID staffProfileId) {
        if (staffProfileId == null) throw invalid();
        var counts = new java.util.EnumMap<AdminRequestStatus, Long>(AdminRequestStatus.class);
        for (AdminRequestStatus status : AdminRequestStatus.values()) {
            counts.put(status, requests.countByRequestTypeAndStaffProfileIdAndStatus(
                    AdminRequestType.SHIFT_UNAVAILABILITY, staffProfileId, status));
        }
        return counts;
    }

    @Override
    @Transactional(readOnly = true)
    public List<AdminRequestView> findOverlappingShiftRequests(UUID staffProfileId, Instant from, Instant to) {
        validateInterval(staffProfileId, from, to);
        return requests.findOverlappingStaffRequests(AdminRequestType.SHIFT_UNAVAILABILITY, staffProfileId,
                        List.of(AdminRequestStatus.PENDING, AdminRequestStatus.APPROVED), from, to)
                .stream().map(AdminRequestServiceImpl::view).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<AdminRequestInterval> activeShiftIntervals(Collection<UUID> staffProfileIds, Instant from, Instant to) {
        if (staffProfileIds == null || staffProfileIds.isEmpty()) return List.of();
        if (staffProfileIds.stream().anyMatch(id -> id == null) || from == null || to == null || !from.isBefore(to)) {
            throw invalid();
        }
        return requests.findActiveStaffIntervals(AdminRequestType.SHIFT_UNAVAILABILITY,
                        staffProfileIds.stream().distinct().toList(),
                        List.of(AdminRequestStatus.PENDING, AdminRequestStatus.APPROVED), from, to)
                .stream().map(row -> new AdminRequestInterval(row.staffProfileId(), row.startsAt(), row.endsAt()))
                .sorted(Comparator.comparing(AdminRequestInterval::startsAt)).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public Set<UUID> unavailableStaffProfileIdsAt(Collection<UUID> staffProfileIds, Instant at) {
        if (staffProfileIds == null || staffProfileIds.isEmpty()) return Set.of();
        if (staffProfileIds.stream().anyMatch(id -> id == null) || at == null) throw invalid();
        return Set.copyOf(requests.findUnavailableStaffProfileIdsAt(AdminRequestType.SHIFT_UNAVAILABILITY,
                staffProfileIds.stream().distinct().toList(),
                List.of(AdminRequestStatus.PENDING, AdminRequestStatus.APPROVED), at));
    }

    private static void validateDraft(AdminRequestDraft draft) {
        if (draft == null || draft.type() == null || draft.requestedByAccountId() == null || draft.createdAt() == null) {
            throw invalid();
        }
        if (draft.type() == AdminRequestType.REFUND_APPROVAL) {
            if (draft.invoiceItemId() == null || draft.staffProfileId() != null
                    || draft.startsAt() != null || draft.endsAt() != null) throw invalid();
            return;
        }
        if (draft.invoiceItemId() != null || draft.staffProfileId() == null || draft.startsAt() == null
                || draft.endsAt() == null || !draft.startsAt().isBefore(draft.endsAt())
                || draft.requestNote() == null || draft.requestNote().isBlank()
                || draft.requestNote().trim().length() > 1000) throw invalid();
    }

    private static void validateInterval(UUID staffProfileId, Instant from, Instant to) {
        if (staffProfileId == null || from == null || to == null || !from.isBefore(to)) throw invalid();
    }

    private static String clean(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private static AdminRequestView view(AdminRequestJpaEntity row) {
        return new AdminRequestView(row.id(), row.requestType(), row.requestedByAccountId(), row.status(),
                row.requestNote(), row.invoiceItemId(), row.staffProfileId(), row.startsAt(), row.endsAt(),
                row.createdAt(), row.resolvedByAccountId(), row.resolvedAt(), row.resolutionNote(), row.version());
    }

    private static AdminRequestOperationException invalid() {
        return new AdminRequestOperationException("VALIDATION_FAILED");
    }
}
