package fu.fa26.sep490.g58.otcms_be.appointment.service;

import fu.fa26.sep490.g58.otcms_be.appointment.model.dto.response.DoctorShiftSlotsResponse;
import java.util.UUID;

public interface AdminDoctorShiftSlotService {
    DoctorShiftSlotsResponse getSlots(UUID doctorProfileId, UUID shiftId);
}
