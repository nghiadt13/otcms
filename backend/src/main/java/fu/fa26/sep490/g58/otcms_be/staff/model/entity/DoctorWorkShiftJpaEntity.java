package fu.fa26.sep490.g58.otcms_be.staff.model.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.ArrayList;
import java.util.List;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.SQLRestriction;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "work_shifts")
@SQLRestriction("record_type = 'ASSIGNMENT'")
public class DoctorWorkShiftJpaEntity {
    @Id private UUID id;
    @Column(name = "staff_profile_id", nullable = false) private UUID doctorProfileId;
    @Column(name = "room_id") private UUID roomId;
    @Column(name = "starts_at", nullable = false) private Instant startsAt;
    @Column(name = "ends_at", nullable = false) private Instant endsAt;
    @Column(name = "shift_template_id") private UUID shiftTemplateId;
    @Column(name = "slot_duration_minutes_snapshot") private Integer slotDurationMinutesSnapshot;
    @Column(name = "end_buffer_minutes_snapshot") private Integer endBufferMinutesSnapshot;
    @Column(name = "slot_cadence_anchor_at") private Instant slotCadenceAnchorAt;
    @Column(name = "is_substitute", nullable = false) private boolean substitute;
    @Column(name = "origin_shift_id") private UUID originShiftId;
    @Column(name = "segment_status", nullable = false) private String segmentStatus = "ACTIVE";
    @Column(name = "segment_effective_at") private Instant segmentEffectiveAt;
    @Column(name = "transferred_to_staff_id") private UUID transferredToStaffId;
    @Column(name = "booking_published_at") private Instant bookingPublishedAt;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "blocked_slot_starts", nullable = false, columnDefinition = "jsonb")
    private List<Instant> blockedSlotStarts = new ArrayList<>();
    protected DoctorWorkShiftJpaEntity() { }
    public DoctorWorkShiftJpaEntity(UUID id, UUID doctorProfileId, Instant startsAt, Instant endsAt) {
        this(id, doctorProfileId, startsAt, endsAt, null);
    }
    public DoctorWorkShiftJpaEntity(UUID id, UUID doctorProfileId, Instant startsAt, Instant endsAt, UUID roomId) {
        this(id, doctorProfileId, startsAt, endsAt, roomId, null, null, null);
    }
    public DoctorWorkShiftJpaEntity(UUID id, UUID doctorProfileId, Instant startsAt, Instant endsAt, UUID roomId,
            UUID shiftTemplateId, Integer slotDurationMinutesSnapshot, Integer endBufferMinutesSnapshot) {
        this.id = id; this.doctorProfileId = doctorProfileId; this.startsAt = startsAt; this.endsAt = endsAt;
        this.originShiftId = id;
        this.roomId = roomId; this.shiftTemplateId = shiftTemplateId;
        this.slotDurationMinutesSnapshot = slotDurationMinutesSnapshot;
        this.endBufferMinutesSnapshot = endBufferMinutesSnapshot;
    }
    public void updateInterval(Instant startsAt, Instant endsAt) { updateInterval(startsAt, endsAt, roomId); }
    public void updateInterval(Instant startsAt, Instant endsAt, UUID roomId) {
        updateInterval(startsAt, endsAt, roomId, null, null, null);
    }
    public void updateInterval(Instant startsAt, Instant endsAt, UUID roomId, UUID shiftTemplateId,
            Integer slotDurationMinutesSnapshot, Integer endBufferMinutesSnapshot) {
        updateInterval(startsAt, endsAt, roomId, shiftTemplateId, slotDurationMinutesSnapshot,
                endBufferMinutesSnapshot, slotCadenceAnchorAt);
    }
    public void updateInterval(Instant startsAt, Instant endsAt, UUID roomId, UUID shiftTemplateId,
            Integer slotDurationMinutesSnapshot, Integer endBufferMinutesSnapshot, Instant slotCadenceAnchorAt) {
        this.startsAt = startsAt; this.endsAt = endsAt; this.roomId = roomId;
        this.shiftTemplateId = shiftTemplateId;
        this.slotDurationMinutesSnapshot = slotDurationMinutesSnapshot;
        this.endBufferMinutesSnapshot = endBufferMinutesSnapshot;
        this.slotCadenceAnchorAt = slotCadenceAnchorAt;
    }
    public boolean publishBooking(Instant publishedAt) {
        if (publishedAt == null) throw new IllegalArgumentException("Publication time is required");
        if (bookingPublishedAt != null) return false;
        bookingPublishedAt = publishedAt;
        return true;
    }
    public boolean blockSlot(Instant startsAt) {
        if (startsAt == null) throw new IllegalArgumentException("Slot start is required");
        if (blockedSlotStarts.contains(startsAt)) return false;
        blockedSlotStarts = new ArrayList<>(blockedSlotStarts);
        blockedSlotStarts.add(startsAt);
        blockedSlotStarts.sort(Instant::compareTo);
        return true;
    }
    public boolean unblockSlot(Instant startsAt) {
        if (startsAt == null) throw new IllegalArgumentException("Slot start is required");
        if (!blockedSlotStarts.contains(startsAt)) return false;
        blockedSlotStarts = new ArrayList<>(blockedSlotStarts);
        blockedSlotStarts.remove(startsAt);
        return true;
    }
    public boolean hasBlockedSlots() { return !blockedSlotStarts.isEmpty(); }
    public void reassignTo(UUID staffProfileId) { this.doctorProfileId = staffProfileId; this.substitute = true; }
    public void markSubstitute() { this.substitute = true; }
    public boolean isSubstitute() { return substitute; }
    public DoctorWorkShiftJpaEntity copySegment(UUID newId, UUID staffProfileId, Instant startsAt,
            Instant endsAt, Instant cadenceAnchor) {
        var copy = new DoctorWorkShiftJpaEntity(newId, staffProfileId, startsAt, endsAt, roomId,
                shiftTemplateId, slotDurationMinutesSnapshot, endBufferMinutesSnapshot);
        copy.slotCadenceAnchorAt = cadenceAnchor;
        copy.originShiftId = originShiftId == null ? id : originShiftId;
        copy.substitute = substitute;
        copy.bookingPublishedAt = bookingPublishedAt;
        copy.blockedSlotStarts = blockedSlotStarts.stream()
                .filter(start -> !start.isBefore(startsAt) && start.isBefore(endsAt))
                .collect(java.util.stream.Collectors.toCollection(ArrayList::new));
        return copy;
    }
    public void clearBlockedSlots() { blockedSlotStarts = new ArrayList<>(); }
    public UUID id() { return id; }
    public UUID originShiftId() { return originShiftId == null ? id : originShiftId; }
    public String segmentStatus() { return segmentStatus; }
    public boolean isActive() { return "ACTIVE".equals(segmentStatus); }
    public void restore() { segmentStatus = "ACTIVE"; segmentEffectiveAt = null; }
    public void cancel(Instant effectiveAt) {
        if (originShiftId == null) originShiftId = id;
        segmentStatus = "CANCELLED";
        segmentEffectiveAt = effectiveAt;
    }
    public UUID doctorProfileId() { return doctorProfileId; }
    public UUID roomId() { return roomId; }
    public Instant startsAt() { return startsAt; }
    public Instant endsAt() { return endsAt; }
    public UUID shiftTemplateId() { return shiftTemplateId; }
    public Integer slotDurationMinutesSnapshot() { return slotDurationMinutesSnapshot; }
    public Integer endBufferMinutesSnapshot() { return endBufferMinutesSnapshot; }
    public Instant slotCadenceAnchorAt() { return slotCadenceAnchorAt; }
    public Instant bookingPublishedAt() { return bookingPublishedAt; }
    public boolean bookingPublished() { return bookingPublishedAt != null; }
    public List<Instant> blockedSlotStarts() { return List.copyOf(blockedSlotStarts); }
}
