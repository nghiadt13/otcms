package fu.fa26.sep490.g58.otcms_be.appointment.controller;

import fu.fa26.sep490.g58.otcms_be.appointment.model.dto.response.DoctorShiftSlotsResponse;
import fu.fa26.sep490.g58.otcms_be.appointment.service.AdminDoctorShiftSlotService;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@RestController
@PreAuthorize("hasAuthority('ROLE_ADMIN')")
public class AdminDoctorShiftSlotController {
    private final AdminDoctorShiftSlotService slots;

    public AdminDoctorShiftSlotController(AdminDoctorShiftSlotService slots) {
        this.slots = slots;
    }

    @GetMapping("/api/v1/admin/doctors/{doctorProfileId}/shifts/{shiftId}/slots")
    public DoctorShiftSlotsResponse getSlots(@PathVariable UUID doctorProfileId, @PathVariable UUID shiftId) {
        return slots.getSlots(doctorProfileId, shiftId);
    }
}
