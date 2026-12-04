package fu.fa26.sep490.g58.otcms_be.visit.service;

import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import java.time.OffsetDateTime;
import java.util.UUID;

public class CreateWalkInVisitCommand {
    private final UUID actorAccountId;
    private final AccountRole actorRole;
    private final UUID patientProfileId;
    private final UUID priorAppointmentId;
    private final UUID doctorProfileId;
    private final UUID serviceId;
    private final UUID shiftId;
    private final OffsetDateTime startTime;
    private final String idempotencyKey;
    private final String correlationId;

    public CreateWalkInVisitCommand(UUID actorAccountId, AccountRole actorRole, UUID patientProfileId,
            UUID priorAppointmentId, UUID doctorProfileId, UUID serviceId, String idempotencyKey,
            String correlationId) {
        this(actorAccountId, actorRole, patientProfileId, priorAppointmentId, doctorProfileId, serviceId,
                null, null, idempotencyKey, correlationId);
    }

    public CreateWalkInVisitCommand(UUID actorAccountId, AccountRole actorRole, UUID patientProfileId,
            UUID priorAppointmentId, UUID doctorProfileId, UUID serviceId, UUID shiftId,
            OffsetDateTime startTime, String idempotencyKey, String correlationId) {
        this.actorAccountId = actorAccountId;
        this.actorRole = actorRole;
        this.patientProfileId = patientProfileId;
        this.priorAppointmentId = priorAppointmentId;
        this.doctorProfileId = doctorProfileId;
        this.serviceId = serviceId;
        this.shiftId = shiftId;
        this.startTime = startTime;
        this.idempotencyKey = idempotencyKey;
        this.correlationId = correlationId;
    }

    public UUID actorAccountId() { return actorAccountId; }
    public AccountRole actorRole() { return actorRole; }
    public UUID patientProfileId() { return patientProfileId; }
    public UUID priorAppointmentId() { return priorAppointmentId; }
    public UUID doctorProfileId() { return doctorProfileId; }
    public UUID serviceId() { return serviceId; }
    public UUID shiftId() { return shiftId; }
    public OffsetDateTime startTime() { return startTime; }
    public String idempotencyKey() { return idempotencyKey; }
    public String correlationId() { return correlationId; }
}
