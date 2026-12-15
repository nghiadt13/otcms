package fu.fa26.sep490.g58.otcms_be.appointment.exception;

import fu.fa26.sep490.g58.otcms_be.appointment.controller.AppointmentBookingController;
import fu.fa26.sep490.g58.otcms_be.appointment.exception.AppointmentBookingException;
import fu.fa26.sep490.g58.otcms_be.common.api.ErrorResponse;
import fu.fa26.sep490.g58.otcms_be.common.web.CorrelationIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;

@RestControllerAdvice(assignableTypes = {AppointmentBookingController.class,
        fu.fa26.sep490.g58.otcms_be.appointment.controller.AppointmentArrivalController.class,
        fu.fa26.sep490.g58.otcms_be.appointment.controller.PublicCounterQueueController.class})
public class AppointmentBookingExceptionHandler {
    /** Wrong role on a booking/arrival endpoint (MSG-50 = access denied in the appointment flow). */
    @ExceptionHandler(org.springframework.security.access.AccessDeniedException.class)
    public ResponseEntity<ErrorResponse> accessDenied(HttpServletRequest request) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(ErrorResponse.of("MSG-50", "Access denied",
                fu.fa26.sep490.g58.otcms_be.common.web.CorrelationIdFilter.current(request)));
    }

    @ExceptionHandler(AppointmentBookingException.class)
    public ResponseEntity<ErrorResponse> handle(AppointmentBookingException exception, HttpServletRequest request) {
        HttpStatus status = switch (exception.code()) {
            case "ACCESS_DENIED" -> HttpStatus.FORBIDDEN;
            case "PATIENT_PROFILE_NOT_FOUND" -> HttpStatus.NOT_FOUND;
            case "SOURCE_VISIT_NOT_FOUND" -> HttpStatus.NOT_FOUND;
            case "APPOINTMENT_NOT_FOUND" -> HttpStatus.NOT_FOUND;
            case "APPOINTMENT_NOT_CHANGEABLE" -> HttpStatus.CONFLICT;
            case "VISIT_CAPACITY_NOT_AVAILABLE" -> HttpStatus.CONFLICT;
            case "VISIT_LINK_CONFLICT", "VISIT_CANCELLATION_NOT_ALLOWED", "IDEMPOTENCY_CONFLICT",
                    "ARRIVAL_RECORD_CONFLICT", "MSG-94", "VISIT_EXAM_STATE_CONFLICT",
                    "VISIT_COMPLETION_NOT_ALLOWED", "PATIENT_HAS_OPEN_VISIT",
                    "PATIENT_SESSION_BOOKING_LIMIT" -> HttpStatus.CONFLICT;
            case "APPOINTMENT_CHANGE_TOO_LATE" -> HttpStatus.UNPROCESSABLE_ENTITY;
            case "SERVICE_NOT_BOOKABLE", "DOCTOR_NOT_ELIGIBLE", "BOOKING_TIME_IN_PAST",
                    "BOOKING_WINDOW_VIOLATION", "BOOKING_NOTICE_TOO_SHORT", "CHECK_IN_TIME_NOT_ALLOWED",
                    "NO_SHOW_NOT_ALLOWED", "PATIENT_IDENTITY_MISMATCH" -> HttpStatus.UNPROCESSABLE_ENTITY;
            case "ARRIVAL_PROOF_INVALID", "ARRIVAL_PROOF_EXPIRED" -> HttpStatus.UNPROCESSABLE_ENTITY;
            case "FOLLOW_UP_NOT_ALLOWED" -> HttpStatus.UNPROCESSABLE_ENTITY;
            case "SLOT_UNAVAILABLE" -> HttpStatus.CONFLICT;
            case "DEPENDENCY_UNAVAILABLE", "ARRIVAL_PROOF_UNAVAILABLE", "EMAIL_DELIVERY_UNAVAILABLE" ->
                    HttpStatus.SERVICE_UNAVAILABLE;
            case "REFUND_OTP_INVALID" -> HttpStatus.UNPROCESSABLE_ENTITY;
            case "RATE_LIMIT_EXCEEDED" -> HttpStatus.TOO_MANY_REQUESTS;
            default -> HttpStatus.BAD_REQUEST;
        };
        if ("ARRIVAL_PROOF_EXPIRED".equals(exception.code())) {
            return ResponseEntity.status(status).body(ErrorResponse.withFieldErrors("MSG-37",
                    "The check-in QR code has expired. Scan a new code at the reception counter.",
                    CorrelationIdFilter.current(request), List.of(new ErrorResponse.FieldError("proof", "MSG-37"))));
        }
        String message = "FOLLOW_UP_NOT_ALLOWED".equals(exception.code())
                ? "Chưa thể đặt lịch tái khám: cần hoàn tất ghi nhận khám và lượt khám phải có chỉ định tái khám. "
                        + "Vui lòng kiểm tra hai điều kiện này rồi thử lại."
                : "Appointment command was rejected";
        return ResponseEntity.status(status).body(ErrorResponse.of(AppointmentMsgCodes.of(exception.code()),
                message, CorrelationIdFilter.current(request)));
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ErrorResponse> malformed(HttpMessageNotReadableException exception, HttpServletRequest request) {
        return ResponseEntity.badRequest().body(ErrorResponse.of("MSG-31", "Invalid request body",
                CorrelationIdFilter.current(request)));
    }

    /** UUID/ngày/số sai kiểu trong path hoặc query, hoặc thiếu tham số bắt buộc: lỗi 400 cùng mã MSG-31. */
    @ExceptionHandler({org.springframework.web.method.annotation.MethodArgumentTypeMismatchException.class,
            org.springframework.web.bind.MissingServletRequestParameterException.class})
    public ResponseEntity<ErrorResponse> invalidParameter(Exception exception, HttpServletRequest request) {
        return ResponseEntity.badRequest().body(ErrorResponse.of("MSG-31", "Invalid request parameter",
                CorrelationIdFilter.current(request)));
    }

    /** Sai Content-Type (không phải JSON): 415 thay vì thân lỗi mặc định của Spring. */
    @ExceptionHandler(org.springframework.web.HttpMediaTypeNotSupportedException.class)
    public ResponseEntity<ErrorResponse> unsupportedMediaType(Exception exception, HttpServletRequest request) {
        return ResponseEntity.status(HttpStatus.UNSUPPORTED_MEDIA_TYPE).body(ErrorResponse.of("MSG-31",
                "Unsupported content type", CorrelationIdFilter.current(request)));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ErrorResponse> invalidRequest(MethodArgumentNotValidException exception,
            HttpServletRequest request) {
        return ResponseEntity.badRequest().body(ErrorResponse.of("MSG-31", "Invalid request body",
                CorrelationIdFilter.current(request)));
    }
}
