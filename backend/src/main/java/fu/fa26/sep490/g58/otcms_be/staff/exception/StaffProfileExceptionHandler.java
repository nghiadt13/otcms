package fu.fa26.sep490.g58.otcms_be.staff.exception;

import fu.fa26.sep490.g58.otcms_be.common.api.ErrorResponse;
import fu.fa26.sep490.g58.otcms_be.staff.controller.StaffProfileAdminController;
import fu.fa26.sep490.g58.otcms_be.staff.controller.StaffShiftAdminController;
import fu.fa26.sep490.g58.otcms_be.staff.controller.StaffShiftSelfController;
import fu.fa26.sep490.g58.otcms_be.staff.controller.StaffUnavailabilitySelfController;
import fu.fa26.sep490.g58.otcms_be.staff.controller.AdminShiftUnavailabilityController;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;

@RestControllerAdvice(assignableTypes = {
        StaffProfileAdminController.class,
        StaffShiftAdminController.class,
        StaffShiftSelfController.class,
        StaffUnavailabilitySelfController.class,
        AdminShiftUnavailabilityController.class
})
public class StaffProfileExceptionHandler {
    @ExceptionHandler(StaffProfileException.class)
    public ResponseEntity<ErrorResponse> handle(StaffProfileException ex) {
        HttpStatus status = switch (ex.getMessage()) {
            case "STAFF_PROFILE_NOT_FOUND" -> HttpStatus.NOT_FOUND;
            case "ACCESS_DENIED", "STAFF_UNAVAILABILITY_REQUEST_FORBIDDEN" -> HttpStatus.FORBIDDEN;
            case "STAFF_UNAVAILABILITY_REQUEST_NOT_FOUND" -> HttpStatus.NOT_FOUND;
            case "STAFF_ACCOUNT_UNAVAILABLE", "STAFF_PROFILE_CONFLICT", "DOCTOR_HAS_FUTURE_APPOINTMENTS",
                    "STAFF_SHIFT_CONFLICT", "STAFF_SHIFT_UNAVAILABLE", "STAFF_SHIFT_NOT_EDITABLE",
                    "STAFF_UNAVAILABILITY_REQUEST_CONFLICT", "STAFF_UNAVAILABILITY_REQUEST_VERSION_CONFLICT",
                    "STAFF_UNAVAILABILITY_IMPACT_CONFLICT" -> HttpStatus.CONFLICT;
            default -> HttpStatus.BAD_REQUEST;
        };
        String message = ex.getDetailMessage() != null ? ex.getDetailMessage() : defaultMessageFor(ex.getMessage());
        return ResponseEntity.status(status).body(ErrorResponse.of(msgCodeFor(ex.getMessage()),
                message, UUID.randomUUID().toString()));
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<ErrorResponse> oversize(MaxUploadSizeExceededException ex) {
        return ResponseEntity.status(413).body(ErrorResponse.of("MSG-22",
                "Staff photo exceeds the maximum allowed size", UUID.randomUUID().toString()));
    }

    @ExceptionHandler(MissingServletRequestPartException.class)
    public ResponseEntity<ErrorResponse> missingPart(MissingServletRequestPartException ex) {
        return ResponseEntity.badRequest().body(ErrorResponse.of("MSG-22",
                "Required multipart part is missing", UUID.randomUUID().toString()));
    }

    /** Maps the technical staff code to its R3 MSG code; the technical code only drives the HTTP status. */
    private static String msgCodeFor(String technical) {
        return switch (technical) {
            case "STAFF_PROFILE_NOT_FOUND", "STAFF_ACCOUNT_UNAVAILABLE", "STAFF_PROFILE_CONFLICT" -> "MSG-23";
            case "DOCTOR_HAS_FUTURE_APPOINTMENTS" -> "MSG-36";
            case "STAFF_SHIFT_CONFLICT", "STAFF_SHIFT_UNAVAILABLE" -> "MSG-35";
            case "STAFF_SHIFT_NOT_EDITABLE" -> "MSG-33";
            case "STAFF_SHIFT_REQUEST_INVALID" -> "MSG-34";
            case "STAFF_UNAVAILABILITY_REQUEST_INVALID" -> "MSG-12";
            case "STAFF_UNAVAILABILITY_REQUEST_NOT_FOUND" -> "MSG-41";
            case "STAFF_UNAVAILABILITY_REQUEST_FORBIDDEN", "ACCESS_DENIED" -> "MSG-40";
            case "STAFF_UNAVAILABILITY_REQUEST_VERSION_CONFLICT" -> "MSG-16";
            case "STAFF_UNAVAILABILITY_REQUEST_CONFLICT", "STAFF_UNAVAILABILITY_IMPACT_CONFLICT" -> "MSG-42";
            case "VALIDATION_FAILED" -> "MSG-22";
            default -> "MSG-04";
        };
    }

    private static String defaultMessageFor(String technical) {
        return switch (technical) {
            case "STAFF_SHIFT_CONFLICT" ->
                    "Nhân viên hoặc phòng đã có ca làm việc trùng trong khoảng thời gian này. Vui lòng chọn giờ hoặc phòng khác.";
            case "STAFF_SHIFT_UNAVAILABLE" ->
                    "Nhân viên đã được duyệt báo nghỉ/báo bận trong khoảng thời gian này. Vui lòng chọn nhân viên khác hoặc thời gian khác.";
            case "STAFF_SHIFT_NOT_EDITABLE" ->
                    "Ca làm việc hoặc khung trực đã qua hoặc không còn hiệu lực để thao tác. Vui lòng tải lại danh sách.";
            case "STAFF_UNAVAILABILITY_REQUEST_INVALID" ->
                    "Khoảng thời gian hoặc lý do báo nghỉ/báo bận chưa hợp lệ. Hãy kiểm tra lại thông tin.";
            case "STAFF_UNAVAILABILITY_REQUEST_NOT_FOUND" ->
                    "Yêu cầu báo nghỉ/báo bận không còn tồn tại. Hãy tải lại danh sách.";
            case "STAFF_UNAVAILABILITY_REQUEST_FORBIDDEN", "ACCESS_DENIED" ->
                    "Bạn không có quyền thực hiện thao tác với yêu cầu báo nghỉ/báo bận này.";
            case "STAFF_UNAVAILABILITY_REQUEST_VERSION_CONFLICT" ->
                    "Yêu cầu vừa được cập nhật ở nơi khác. Hãy tải lại để xem trạng thái mới nhất.";
            case "STAFF_UNAVAILABILITY_REQUEST_CONFLICT" ->
                    "Yêu cầu trùng với một khoảng báo nghỉ/báo bận khác đã gửi hoặc đã duyệt.";
            case "STAFF_UNAVAILABILITY_IMPACT_CONFLICT" ->
                    "Còn lượt khám đang thực hiện trong khoảng thời gian này. Chờ hoàn tất rồi mới duyệt được.";
            default -> "Staff profile request could not be completed";
        };
    }
}
