package fu.fa26.sep490.g58.otcms_be.visit.model.dto.request;

import java.util.UUID;
import java.time.OffsetDateTime;
import jakarta.validation.constraints.NotNull;
import io.swagger.v3.oas.annotations.media.Schema;
import fu.fa26.sep490.g58.otcms_be.common.api.StrictRequestBody;

@Schema(name = "WalkInRequest")
public class CreateWalkInVisitRequest extends StrictRequestBody {
    @NotNull
    private UUID patientProfileId;
    private UUID priorAppointmentId;
    /** Doctor chosen by reception; must be on shift when the walk-in is created. */
    @NotNull
    private UUID doctorProfileId;
    /** EXAMINATION service whose price is the walk-in fee (0 = free, numbered at once). */
    @NotNull
    private UUID serviceId;
    @NotNull
    private UUID shiftId;
    @NotNull
    private OffsetDateTime startTime;

    public CreateWalkInVisitRequest() { }

    public UUID getPatientProfileId() { return patientProfileId; }
    public void setPatientProfileId(UUID patientProfileId) { this.patientProfileId = patientProfileId; }
    @Schema(nullable = true)
    public UUID getPriorAppointmentId() { return priorAppointmentId; }
    public void setPriorAppointmentId(UUID priorAppointmentId) { this.priorAppointmentId = priorAppointmentId; }
    public UUID getDoctorProfileId() { return doctorProfileId; }
    public void setDoctorProfileId(UUID doctorProfileId) { this.doctorProfileId = doctorProfileId; }
    public UUID getServiceId() { return serviceId; }
    public void setServiceId(UUID serviceId) { this.serviceId = serviceId; }
    public UUID getShiftId() { return shiftId; }
    public void setShiftId(UUID shiftId) { this.shiftId = shiftId; }
    public OffsetDateTime getStartTime() { return startTime; }
    public void setStartTime(OffsetDateTime startTime) { this.startTime = startTime; }
}
