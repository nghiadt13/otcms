package fu.fa26.sep490.g58.otcms_be.staff.model.dto;

import java.time.LocalTime;
import java.util.UUID;

public final class ShiftTemplateDtos {
    private ShiftTemplateDtos() { }
    public record Response(UUID id, String code, String displayName, LocalTime startsAtLocal, LocalTime endsAtLocal,
            short endDayOffset, int slotDurationMinutes, int endBufferMinutes, boolean active, long version) { }
    public record Update(String displayName, LocalTime startsAtLocal, LocalTime endsAtLocal,
            Short endDayOffset, Integer slotDurationMinutes, Integer endBufferMinutes, Boolean active, Long version) { }
}
