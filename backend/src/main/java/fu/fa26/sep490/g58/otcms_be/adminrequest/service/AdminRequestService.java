package fu.fa26.sep490.g58.otcms_be.adminrequest.service;

import fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestDraft;
import fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestInterval;
import fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestStatus;
import fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestType;
import fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestView;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

/** Public request workflow service; Billing and Staff retain their own business decisions. */
public interface AdminRequestService {
    AdminRequestView create(AdminRequestDraft draft);
    Optional<AdminRequestView> pendingRefundApproval(UUID invoiceItemId);
    Optional<AdminRequestView> latestRefundApproval(UUID invoiceItemId);
    List<AdminRequestView> refundApprovalsForItems(Collection<UUID> invoiceItemIds);
    List<UUID> refundItemIdsWithPendingRequest();
    List<UUID> refundItemIdsWithApprovedRequest();
    Optional<AdminRequestView> findRequest(UUID requestId);
    List<AdminRequestView> findRequests(Collection<UUID> requestIds);
    AdminRequestView resolve(UUID requestId, long expectedVersion, AdminRequestStatus target,
            UUID actorAccountId, String note, Instant now);
    Optional<AdminRequestView> findShiftRequest(UUID requestId);
    Page<AdminRequestView> findShiftRequests(AdminRequestStatus status, int page, int size);
    List<AdminRequestView> findAllShiftRequests(AdminRequestStatus status);
    java.util.Map<AdminRequestStatus, Long> countShiftRequestsByStatus();
    List<AdminRequestView> findShiftRequestsForStaff(UUID staffProfileId);
    Page<AdminRequestView> findShiftRequestsForStaff(UUID staffProfileId, AdminRequestStatus status, Pageable pageable);
    java.util.Map<AdminRequestStatus, Long> countShiftRequestsForStaff(UUID staffProfileId);
    List<AdminRequestView> findOverlappingShiftRequests(UUID staffProfileId, Instant from, Instant to);
    List<AdminRequestInterval> activeShiftIntervals(Collection<UUID> staffProfileIds, Instant from, Instant to);
    Set<UUID> unavailableStaffProfileIdsAt(Collection<UUID> staffProfileIds, Instant at);
}
