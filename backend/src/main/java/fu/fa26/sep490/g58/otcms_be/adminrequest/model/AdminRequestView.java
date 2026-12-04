package fu.fa26.sep490.g58.otcms_be.adminrequest.model;

import java.time.Instant;
import java.util.UUID;

public record AdminRequestView(
        UUID id,
        AdminRequestType type,
        UUID requestedByAccountId,
        AdminRequestStatus status,
        String requestNote,
        UUID invoiceItemId,
        UUID staffProfileId,
        Instant startsAt,
        Instant endsAt,
        Instant createdAt,
        UUID resolvedByAccountId,
        Instant resolvedAt,
        String resolutionNote,
        long version) { }
