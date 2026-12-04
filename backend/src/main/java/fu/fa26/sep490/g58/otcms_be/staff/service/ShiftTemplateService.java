package fu.fa26.sep490.g58.otcms_be.staff.service;

import fu.fa26.sep490.g58.otcms_be.staff.model.dto.ShiftTemplateDtos;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;

public interface ShiftTemplateService {
    List<ShiftTemplateDtos.Response> list();
    ShiftTemplateDtos.Response update(UUID id, ShiftTemplateDtos.Update request, UUID actorId);
    Optional<AssignmentSnapshot> findForAssignment(UUID id, boolean includeInactive);

    record AssignmentSnapshot(UUID id, java.time.LocalTime startsAtLocal, java.time.LocalTime endsAtLocal,
            int endDayOffset, int slotDurationMinutes, int endBufferMinutes) {
        public Instant startsAt(LocalDate date, ZoneId zone) {
            return date.atTime(startsAtLocal).atZone(zone).toInstant();
        }
        public Instant endsAt(LocalDate date, ZoneId zone) {
            return date.plusDays(endDayOffset).atTime(endsAtLocal).atZone(zone).toInstant();
        }
    }
}
