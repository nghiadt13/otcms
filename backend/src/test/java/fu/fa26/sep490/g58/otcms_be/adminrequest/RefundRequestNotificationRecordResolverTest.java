package fu.fa26.sep490.g58.otcms_be.adminrequest;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestStatus;
import fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestType;
import fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestView;
import fu.fa26.sep490.g58.otcms_be.adminrequest.service.AdminRequestService;
import fu.fa26.sep490.g58.otcms_be.adminrequest.service.impl.RefundRequestNotificationRecordResolver;
import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import java.time.Instant;
import java.util.Optional;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class RefundRequestNotificationRecordResolverTest {
    private final AdminRequestService requests = mock(AdminRequestService.class);
    private final RefundRequestNotificationRecordResolver resolver =
            new RefundRequestNotificationRecordResolver(requests);
    private final UUID requesterId = UUID.randomUUID();
    private final UUID requestId = UUID.randomUUID();

    @Test
    void onlyRequesterAndApproversCanOpenRefundRequestLinks() {
        when(requests.findRequest(requestId)).thenReturn(Optional.of(refundRequest(requestId, requesterId)));

        assertTrue(resolver.available(actor(requesterId, AccountRole.RECEPTIONIST), requestId));
        assertTrue(resolver.available(actor(UUID.randomUUID(), AccountRole.ADMIN), requestId));
        assertTrue(resolver.available(actor(UUID.randomUUID(), AccountRole.OWNER), requestId));
        assertFalse(resolver.available(actor(UUID.randomUUID(), AccountRole.RECEPTIONIST), requestId));
        assertFalse(resolver.available(actor(UUID.randomUUID(), AccountRole.PATIENT), requestId));
        assertFalse(resolver.available(null, requestId));
        assertFalse(resolver.available(actor(requesterId, AccountRole.RECEPTIONIST), UUID.randomUUID()));
    }

    @Test
    void batchCheckUsesOneRequestLookupAndKeepsRequestPrivacy() {
        UUID otherId = UUID.randomUUID();
        when(requests.findRequests(List.of(requestId, otherId)))
                .thenReturn(List.of(refundRequest(requestId, requesterId)));

        assertEquals(Set.of(requestId), resolver.available(actor(requesterId, AccountRole.RECEPTIONIST),
                List.of(requestId, otherId)));
    }

    private static AuthenticatedAccount actor(UUID accountId, AccountRole role) {
        return new AuthenticatedAccount(accountId, role, UUID.randomUUID());
    }

    private static AdminRequestView refundRequest(UUID id, UUID requesterId) {
        return new AdminRequestView(id, AdminRequestType.REFUND_APPROVAL, requesterId,
                AdminRequestStatus.PENDING, "private request", UUID.randomUUID(), null,
                null, null, Instant.parse("2026-12-02T10:00:00Z"), null, null, null, 0);
    }
}
