package fu.fa26.sep490.g58.otcms_be.visit.model.dto.response;

import jakarta.validation.constraints.Size;
import java.util.UUID;

public final class QueueRoomDtos {
    private QueueRoomDtos() { }

    public record Entry(UUID id, UUID visitId, Integer queueNumber, String stage, String status, long sortOrder) { }
    /** The service rejects a blank reason (MSG-39); the cap only blocks abuse and maps to the same MSG-39. */
    public record ReturnRequest(UUID beforeEntryId, @Size(max = 500) String reason) { }
    public record Updated(String messageCode, Entry entry) { }
}
