package fu.fa26.sep490.g58.otcms_be.staff.model.dto.response;

import java.time.Instant;
import java.util.UUID;

public class DoctorIntervalResponse {
    private final UUID id;
    private final UUID doctorProfileId;
    private final Instant startsAt;
    private final Instant endsAt;
    private final UUID roomId;
    private final UUID shiftTemplateId;
    private final boolean bookingPublished;
    private final boolean substitute;
    public DoctorIntervalResponse(UUID id, UUID doctorProfileId, Instant startsAt, Instant endsAt) {
        this(id, doctorProfileId, startsAt, endsAt, null);
    }
    public DoctorIntervalResponse(UUID id, UUID doctorProfileId, Instant startsAt, Instant endsAt, UUID roomId) {
        this(id, doctorProfileId, startsAt, endsAt, roomId, null);
    }
    public DoctorIntervalResponse(UUID id, UUID doctorProfileId, Instant startsAt, Instant endsAt, UUID roomId,
            UUID shiftTemplateId) {
        this(id, doctorProfileId, startsAt, endsAt, roomId, shiftTemplateId, true);
    }
    public DoctorIntervalResponse(UUID id, UUID doctorProfileId, Instant startsAt, Instant endsAt, UUID roomId,
            UUID shiftTemplateId, boolean bookingPublished) {
        this(id, doctorProfileId, startsAt, endsAt, roomId, shiftTemplateId, bookingPublished, false);
    }
    public DoctorIntervalResponse(UUID id, UUID doctorProfileId, Instant startsAt, Instant endsAt, UUID roomId,
            UUID shiftTemplateId, boolean bookingPublished, boolean substitute) {
        this.id = id; this.doctorProfileId = doctorProfileId; this.startsAt = startsAt; this.endsAt = endsAt;
        this.roomId = roomId; this.shiftTemplateId = shiftTemplateId;
        this.bookingPublished = bookingPublished;
        this.substitute = substitute;
    }
    public UUID getId() { return id; }
    public UUID getDoctorProfileId() { return doctorProfileId; }
    public Instant getStartsAt() { return startsAt; }
    public Instant getEndsAt() { return endsAt; }
    public UUID getRoomId() { return roomId; }
    public UUID getShiftTemplateId() { return shiftTemplateId; }
    public boolean isBookingPublished() { return bookingPublished; }
    public boolean isSubstitute() { return substitute; }
}
