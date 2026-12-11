package fu.fa26.sep490.g58.otcms_be.staff.exception;

import fu.fa26.sep490.g58.otcms_be.common.api.ErrorResponse;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
public class DoctorProfileExceptionHandler {
    @ExceptionHandler(DoctorProfileException.class)
    public ResponseEntity<ErrorResponse> handle(DoctorProfileException exception) {
        String code = exception.getMessage();
        HttpStatus status = "DOCTOR_ACCOUNT_UNAVAILABLE".equals(code) || "DOCTOR_PROFILE_NOT_FOUND".equals(code)
                || "DOCTOR_SHIFT_NOT_FOUND".equals(code) ? HttpStatus.NOT_FOUND
                : "DOCTOR_ACCOUNT_ALREADY_PROFILED".equals(code) ? HttpStatus.CONFLICT : HttpStatus.BAD_REQUEST;
        if ("ACCESS_DENIED".equals(code)) status = HttpStatus.FORBIDDEN;
        else if ("DEPENDENCY_UNAVAILABLE".equals(code)) status = HttpStatus.SERVICE_UNAVAILABLE;
        else if ("DOCTOR_SHIFT_NOT_PUBLISHED".equals(code) || "DOCTOR_SLOT_UNAVAILABLE".equals(code)) status = HttpStatus.CONFLICT;
        else if (code.endsWith("_BLOCKED") || "DOCTOR_SHIFT_OVERLAP".equals(code)
                || "DOCTOR_SHIFT_UNAVAILABLE".equals(code)
                || "DOCTOR_SHIFT_HAS_LOCKED_SLOTS".equals(code)) status = HttpStatus.CONFLICT;
        String message = exception.getDetailMessage() != null ? exception.getDetailMessage() : defaultMessageFor(code);
        return ResponseEntity.status(status).body(ErrorResponse.of(msgCodeFor(code), message,
                UUID.randomUUID().toString()));
    }

    /** Maps the technical doctor-resource code to its R3 MSG code; the technical code only drives the HTTP status. */
    private static String msgCodeFor(String technical) {
        if (technical.endsWith("_BLOCKED")) return "MSG-36";
        return switch (technical) {
            case "DOCTOR_ACCOUNT_UNAVAILABLE", "DOCTOR_PROFILE_NOT_FOUND", "DOCTOR_ACCOUNT_ALREADY_PROFILED",
                    "ACCESS_DENIED" -> "MSG-23";
            case "DOCTOR_PROFILE_INVALID" -> "MSG-22";
            case "DOCTOR_SCHEDULE_RANGE_INVALID", "DOCTOR_RESOURCE_REQUEST_INVALID" -> "MSG-34";
            case "DOCTOR_SHIFT_NOT_FOUND", "DOCTOR_RESOURCE_IN_PAST" -> "MSG-33";
            case "DOCTOR_SHIFT_NOT_PUBLISHED", "DOCTOR_SLOT_UNAVAILABLE" -> "MSG-30";
            case "DOCTOR_SHIFT_OVERLAP", "DOCTOR_SHIFT_UNAVAILABLE", "DOCTOR_SHIFT_HAS_LOCKED_SLOTS" -> "MSG-35";
            default -> "MSG-04"; // includes DEPENDENCY_UNAVAILABLE: no dedicated R3 code
        };
    }

    private static String defaultMessageFor(String technical) {
        return switch (technical) {
            case "DOCTOR_SHIFT_OVERLAP" ->
                    "Bác sĩ hoặc phòng đã có ca làm việc trùng trong khoảng thời gian này. Vui lòng chọn giờ hoặc phòng khác.";
            case "DOCTOR_SHIFT_UNAVAILABLE" ->
                    "Bác sĩ đã được duyệt báo nghỉ/báo bận trong khoảng thời gian này. Vui lòng chọn thời gian khác hoặc bác sĩ khác.";
            case "DOCTOR_SHIFT_HAS_LOCKED_SLOTS" ->
                    "Ca làm việc đang có slot bị khóa. Vui lòng mở khóa các slot trước khi chỉnh sửa ca.";
            case "DOCTOR_DUTY_TRANSFER_BLOCKED" ->
                    "Không thể chuyển khung trực vì còn lịch hẹn hoặc điều kiện chưa đáp ứng. Vui lòng kiểm tra mục Không thể điều phối.";
            case "DOCTOR_SHIFT_NOT_FOUND" ->
                    "Không tìm thấy ca làm việc hoặc ca đã thay đổi. Vui lòng tải lại trang trước khi thử lại.";
            case "DOCTOR_RESOURCE_IN_PAST" ->
                    "Không thể thao tác với ca hoặc khung trực đã qua. Vui lòng chọn khung trực còn hiệu lực.";
            default -> "Doctor profile request cannot be completed";
        };
    }
}
