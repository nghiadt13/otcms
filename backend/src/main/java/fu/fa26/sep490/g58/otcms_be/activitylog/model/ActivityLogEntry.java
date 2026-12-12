package fu.fa26.sep490.g58.otcms_be.activitylog.model;

import java.time.Instant;

/**
 * One safe activity-log row. {@code reason} is the free text staff typed for the change (correction, cancellation,
 * reschedule, refund, request note); {@code statusAfter} is set only for appointment status changes.
 */
public record ActivityLogEntry(String id, Instant occurredAt, String actorUsername, String actorRole,
    String category, String action, String actionRole, String statusAfter, String recordType, String recordLabel,
    String reason, String recordCode, String systemNote) {
}
