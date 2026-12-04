package fu.fa26.sep490.g58.otcms_be.staff.model.dto.response;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record DutyTransferPreview(List<Item> items, boolean canConfirm) {
    public record Item(UUID appointmentId, Instant startsAt, Instant endsAt, String disposition, String reason) { }
}
