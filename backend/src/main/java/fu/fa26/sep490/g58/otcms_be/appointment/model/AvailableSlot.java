package fu.fa26.sep490.g58.otcms_be.appointment.model;


import java.time.Instant;
import java.util.UUID;

public class AvailableSlot {
    private final UUID serviceId;
    private final UUID doctorProfileId;
    private final Instant startTime;
    private final Instant endTime;
    private final Instant occupiedUntil;
    private final UUID shiftId;
    private final Instant shiftStartsAt;
    private final Instant shiftEndsAt;
    public AvailableSlot(UUID serviceId, UUID doctorProfileId, Instant startTime, Instant endTime, Instant occupiedUntil) {
        this(serviceId, doctorProfileId, startTime, endTime, occupiedUntil, null, null, null);
    }
    public AvailableSlot(UUID serviceId, UUID doctorProfileId, Instant startTime, Instant endTime,
            Instant occupiedUntil, UUID shiftId, Instant shiftStartsAt, Instant shiftEndsAt) {
        this.serviceId = serviceId;
        this.doctorProfileId = doctorProfileId;
        this.startTime = startTime;
        this.endTime = endTime;
        this.occupiedUntil = occupiedUntil;
        this.shiftId = shiftId;
        this.shiftStartsAt = shiftStartsAt;
        this.shiftEndsAt = shiftEndsAt;
    }
    public UUID getServiceId() { return serviceId; }
    public UUID serviceId() { return serviceId; }
    public UUID getDoctorProfileId() { return doctorProfileId; }
    public UUID doctorProfileId() { return doctorProfileId; }
    public Instant getStartTime() { return startTime; }
    public Instant startTime() { return startTime; }
    public Instant getEndTime() { return endTime; }
    public Instant endTime() { return endTime; }
    public Instant getOccupiedUntil() { return occupiedUntil; }
    public Instant occupiedUntil() { return occupiedUntil; }
    public UUID getShiftId() { return shiftId; }
    public UUID shiftId() { return shiftId; }
    public Instant getShiftStartsAt() { return shiftStartsAt; }
    public Instant shiftStartsAt() { return shiftStartsAt; }
    public Instant getShiftEndsAt() { return shiftEndsAt; }
    public Instant shiftEndsAt() { return shiftEndsAt; }
}
