package fu.fa26.sep490.g58.otcms_be.adminrequest.model.entity;

import fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestDraft;
import fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestStatus;
import fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "admin_requests")
public class AdminRequestJpaEntity {
    @Id
    private UUID id;
    @Enumerated(EnumType.STRING)
    @Column(name = "request_type", nullable = false, length = 32)
    private AdminRequestType requestType;
    @Column(name = "requested_by_account_id", nullable = false)
    private UUID requestedByAccountId;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private AdminRequestStatus status;
    @Column(name = "request_note", columnDefinition = "text")
    private String requestNote;
    @Column(name = "invoice_item_id")
    private UUID invoiceItemId;
    @Column(name = "staff_profile_id")
    private UUID staffProfileId;
    @Column(name = "starts_at")
    private Instant startsAt;
    @Column(name = "ends_at")
    private Instant endsAt;
    @Column(name = "created_at", nullable = false)
    private Instant createdAt;
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;
    @Column(name = "resolved_by_account_id")
    private UUID resolvedByAccountId;
    @Column(name = "resolved_at")
    private Instant resolvedAt;
    @Column(name = "resolution_note", columnDefinition = "text")
    private String resolutionNote;
    @Version
    @Column(nullable = false)
    private long version;

    protected AdminRequestJpaEntity() { }

    public static AdminRequestJpaEntity create(UUID id, AdminRequestDraft draft) {
        AdminRequestJpaEntity entity = new AdminRequestJpaEntity();
        entity.id = id;
        entity.requestType = draft.type();
        entity.requestedByAccountId = draft.requestedByAccountId();
        entity.status = AdminRequestStatus.PENDING;
        entity.requestNote = draft.requestNote();
        entity.invoiceItemId = draft.invoiceItemId();
        entity.staffProfileId = draft.staffProfileId();
        entity.startsAt = draft.startsAt();
        entity.endsAt = draft.endsAt();
        entity.createdAt = draft.createdAt();
        entity.updatedAt = draft.createdAt();
        return entity;
    }

    public void resolve(AdminRequestStatus target, UUID actorId, Instant now, String note) {
        if (status != AdminRequestStatus.PENDING) throw new IllegalStateException("Only pending requests can be resolved");
        if (target != AdminRequestStatus.APPROVED && target != AdminRequestStatus.REJECTED
                && target != AdminRequestStatus.WITHDRAWN) {
            throw new IllegalArgumentException("Unsupported request resolution");
        }
        if (actorId == null || now == null) throw new IllegalArgumentException("Resolution actor and time are required");
        status = target;
        resolvedByAccountId = actorId;
        resolvedAt = now;
        resolutionNote = note;
        updatedAt = now;
    }

    public UUID id() { return id; }
    public AdminRequestType requestType() { return requestType; }
    public UUID requestedByAccountId() { return requestedByAccountId; }
    public AdminRequestStatus status() { return status; }
    public String requestNote() { return requestNote; }
    public UUID invoiceItemId() { return invoiceItemId; }
    public UUID staffProfileId() { return staffProfileId; }
    public Instant startsAt() { return startsAt; }
    public Instant endsAt() { return endsAt; }
    public Instant createdAt() { return createdAt; }
    public UUID resolvedByAccountId() { return resolvedByAccountId; }
    public Instant resolvedAt() { return resolvedAt; }
    public String resolutionNote() { return resolutionNote; }
    public long version() { return version; }
}
