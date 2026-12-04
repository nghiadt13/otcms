package fu.fa26.sep490.g58.otcms_be.staff.model.dto.response;

import java.time.Instant;
import java.util.UUID;

public class ShiftResponse {
    private final UUID id;
    private final UUID doctorProfileId;
    private final UUID roomId;
    private final Instant startsAt;
    private final Instant endsAt;
    private final UUID shiftTemplateId;
    private final boolean bookingPublished;
    private final UUID originShiftId;
    private final String segmentStatus;
    private final boolean substitute;
    public ShiftResponse(UUID id, UUID doctorProfileId, Instant startsAt, Instant endsAt) {
        this(id, doctorProfileId, startsAt, endsAt, null);
    }
    public ShiftResponse(UUID id, UUID doctorProfileId, Instant startsAt, Instant endsAt, UUID roomId) {
        this(id, doctorProfileId, startsAt, endsAt, roomId, null);
    }
    public ShiftResponse(UUID id, UUID doctorProfileId, Instant startsAt, Instant endsAt, UUID roomId,
            UUID shiftTemplateId) {
        this(id, doctorProfileId, startsAt, endsAt, roomId, shiftTemplateId, true);
    }
    public ShiftResponse(UUID id, UUID doctorProfileId, Instant startsAt, Instant endsAt, UUID roomId,
            UUID shiftTemplateId, boolean bookingPublished) {
        this(id, doctorProfileId, startsAt, endsAt, roomId, shiftTemplateId, bookingPublished, id, "ACTIVE");
    }
    public ShiftResponse(UUID id, UUID doctorProfileId, Instant startsAt, Instant endsAt, UUID roomId,
            UUID shiftTemplateId, boolean bookingPublished, UUID originShiftId, String segmentStatus) {
        this(id, doctorProfileId, startsAt, endsAt, roomId, shiftTemplateId, bookingPublished, originShiftId, segmentStatus, false);
    }
    public ShiftResponse(UUID id, UUID doctorProfileId, Instant startsAt, Instant endsAt, UUID roomId,
            UUID shiftTemplateId, boolean bookingPublished, UUID originShiftId, String segmentStatus, boolean substitute) {
        this.id = id;
        this.doctorProfileId = doctorProfileId;
        this.roomId = roomId;
        this.startsAt = startsAt;
        this.endsAt = endsAt;
        this.shiftTemplateId = shiftTemplateId;
        this.bookingPublished = bookingPublished;
        this.originShiftId = originShiftId;
        this.segmentStatus = segmentStatus;
        this.substitute = substitute;
    }
    public UUID getId() { return id; }
    public UUID id() { return id; }
    public UUID getDoctorProfileId() { return doctorProfileId; }
    public UUID doctorProfileId() { return doctorProfileId; }
    public UUID getRoomId() { return roomId; }
    public UUID roomId() { return roomId; }
    public Instant getStartsAt() { return startsAt; }
    public Instant startsAt() { return startsAt; }
    public Instant getEndsAt() { return endsAt; }
    public Instant endsAt() { return endsAt; }
    public UUID getShiftTemplateId() { return shiftTemplateId; }
    public UUID shiftTemplateId() { return shiftTemplateId; }
    public boolean isBookingPublished() { return bookingPublished; }
    public UUID getOriginShiftId() { return originShiftId; }
    public String getSegmentStatus() { return segmentStatus; }
    public boolean isSubstitute() { return substitute; }
}
