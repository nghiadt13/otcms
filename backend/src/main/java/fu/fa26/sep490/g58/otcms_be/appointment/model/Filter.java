package fu.fa26.sep490.g58.otcms_be.appointment.model;

import java.time.Instant;
import java.util.Collection;
import java.util.UUID;

public class Filter {
    private final Instant fromInclusive;
    private final Instant toExclusive;
    private final String status;
    private final UUID doctorId;
    private final UUID patientProfileId;
    private final String patientWindow;
    private final Instant evaluatedAt;
    private final Collection<UUID> matchingPatientIds;
    private final String appointmentCodePrefix;
    public Filter(Instant fromInclusive, Instant toExclusive, String status, UUID doctorId, UUID patientProfileId) {
        this(fromInclusive, toExclusive, status, doctorId, patientProfileId, null, null, null, null);
    }
    public Filter(Instant fromInclusive, Instant toExclusive, String status, UUID doctorId, UUID patientProfileId,
            String patientWindow, Instant evaluatedAt) {
        this(fromInclusive, toExclusive, status, doctorId, patientProfileId, patientWindow, evaluatedAt, null, null);
    }
    public Filter(Instant fromInclusive, Instant toExclusive, String status, UUID doctorId, UUID patientProfileId,
            String patientWindow, Instant evaluatedAt, Collection<UUID> matchingPatientIds,
            String appointmentCodePrefix) {
        this.fromInclusive = fromInclusive;
        this.toExclusive = toExclusive;
        this.status = status;
        this.doctorId = doctorId;
        this.patientProfileId = patientProfileId;
        this.patientWindow = patientWindow;
        this.evaluatedAt = evaluatedAt;
        this.matchingPatientIds = matchingPatientIds;
        this.appointmentCodePrefix = appointmentCodePrefix;
    }
    public Instant getFromInclusive() { return fromInclusive; }
    public Instant fromInclusive() { return fromInclusive; }
    public Instant getToExclusive() { return toExclusive; }
    public Instant toExclusive() { return toExclusive; }
    public String getStatus() { return status; }
    public String status() { return status; }
    public UUID getDoctorId() { return doctorId; }
    public UUID doctorId() { return doctorId; }
    public UUID getPatientProfileId() { return patientProfileId; }
    public UUID patientProfileId() { return patientProfileId; }
    public String patientWindow() { return patientWindow; }
    public Instant evaluatedAt() { return evaluatedAt; }
    public Collection<UUID> matchingPatientIds() { return matchingPatientIds; }
    public String appointmentCodePrefix() { return appointmentCodePrefix; }
}
