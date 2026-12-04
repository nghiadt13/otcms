package fu.fa26.sep490.g58.otcms_be.staff.model.dto.response;

import java.util.List;
import java.util.UUID;

public record StaffShiftResponse(String id, String date, String startTime, String endTime,
        String staffId, String staffName, String role, String roomId, String roomName,
        String roomCategory, List<String> allowedActions, String shiftTemplateId, boolean substitute,
        String originShiftId, String segmentStatus, java.time.Instant startsAt, java.time.Instant endsAt) {
    public StaffShiftResponse(String id, String date, String startTime, String endTime,
            String staffId, String staffName, String role, String roomId, String roomName,
            String roomCategory, List<String> allowedActions, String shiftTemplateId, boolean substitute) {
        this(id, date, startTime, endTime, staffId, staffName, role, roomId, roomName,
                roomCategory, allowedActions, shiftTemplateId, substitute, id, "ACTIVE", null, null);
    }
    public StaffShiftResponse(String id, String date, String startTime, String endTime,
            String staffId, String staffName, String role, String roomId, String roomName,
            String roomCategory, List<String> allowedActions, String shiftTemplateId) {
        this(id, date, startTime, endTime, staffId, staffName, role, roomId, roomName,
                roomCategory, allowedActions, shiftTemplateId, false);
    }
    public StaffShiftResponse(String id, String date, String startTime, String endTime,
            String staffId, String staffName, String role, String roomId, String roomName,
            String roomCategory, List<String> allowedActions) {
        this(id, date, startTime, endTime, staffId, staffName, role, roomId, roomName,
                roomCategory, allowedActions, null, false);
    }
}
