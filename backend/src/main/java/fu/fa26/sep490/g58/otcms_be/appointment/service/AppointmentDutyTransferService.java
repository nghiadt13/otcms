package fu.fa26.sep490.g58.otcms_be.appointment.service;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Appointment-owned operations used by the doctor duty transfer workflow. */
public interface AppointmentDutyTransferService {
    List<Candidate> findCandidates(UUID sourceDoctorId, Instant from, Instant to);

    boolean hasDoctorConflict(UUID targetDoctorId, Instant from, Instant to, UUID excludedAppointmentId);

    /** Must run inside the caller's coordinated transaction after all eligibility checks. */
    void reassign(UUID appointmentId, UUID sourceDoctorId, UUID targetDoctorId, UUID actorId, String correlationId);

    record Candidate(UUID appointmentId, UUID patientProfileId, UUID serviceId, UUID visitId,
            Instant startsAt, Instant endsAt, Instant occupiedUntil, String status,
            int durationMinutes, int bufferMinutes) { }
}
