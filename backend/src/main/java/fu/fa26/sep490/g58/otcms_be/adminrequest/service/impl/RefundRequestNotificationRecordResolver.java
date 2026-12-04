package fu.fa26.sep490.g58.otcms_be.adminrequest.service.impl;

import fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestType;
import fu.fa26.sep490.g58.otcms_be.adminrequest.service.AdminRequestService;
import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.notification.model.NotificationRelatedKind;
import fu.fa26.sep490.g58.otcms_be.notification.service.NotificationRelatedRecordResolver;
import java.util.Collection;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class RefundRequestNotificationRecordResolver implements NotificationRelatedRecordResolver {
    private final AdminRequestService requests;

    public RefundRequestNotificationRecordResolver(AdminRequestService requests) {
        this.requests = requests;
    }

    @Override
    public NotificationRelatedKind kind() {
        return NotificationRelatedKind.REFUND_REQUEST;
    }

    @Override
    public boolean available(AuthenticatedAccount actor, UUID requestId) {
        if (actor == null || requestId == null) return false;
        return requests.findRequest(requestId)
                .filter(request -> request.type() == AdminRequestType.REFUND_APPROVAL)
                .filter(request -> canOpen(actor, request))
                .isPresent();
    }

    @Override
    public Set<UUID> available(AuthenticatedAccount actor, Collection<UUID> requestIds) {
        if (actor == null || requestIds == null || requestIds.isEmpty()) return Set.of();
        return requests.findRequests(requestIds).stream()
                .filter(request -> request.type() == AdminRequestType.REFUND_APPROVAL)
                .filter(request -> canOpen(actor, request))
                .map(request -> request.id()).collect(java.util.stream.Collectors.toSet());
    }

    private static boolean canOpen(AuthenticatedAccount actor,
            fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestView request) {
        return actor.accountRole() == AccountRole.ADMIN || actor.accountRole() == AccountRole.OWNER
                || actor.accountId().equals(request.requestedByAccountId());
    }
}
