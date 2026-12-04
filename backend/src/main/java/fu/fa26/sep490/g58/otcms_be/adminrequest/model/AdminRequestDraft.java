package fu.fa26.sep490.g58.otcms_be.adminrequest.model;

import java.time.Instant;
import java.util.UUID;

public record AdminRequestDraft(
        AdminRequestType type,
        UUID requestedByAccountId,
        String requestNote,
        UUID invoiceItemId,
        UUID staffProfileId,
        Instant startsAt,
        Instant endsAt,
        Instant createdAt) { }
