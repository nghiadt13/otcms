package fu.fa26.sep490.g58.otcms_be.imaging.exception;

import fu.fa26.sep490.g58.otcms_be.common.api.ErrorResponse;
import fu.fa26.sep490.g58.otcms_be.common.web.CorrelationIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolationException;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.bind.MissingRequestHeaderException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice(basePackages = "fu.fa26.sep490.g58.otcms_be.imaging.controller")
@Order(Ordered.HIGHEST_PRECEDENCE)
public class ImagingApiExceptionHandler {
    /** Wrong role on an imaging endpoint. */
    @ExceptionHandler(org.springframework.security.access.AccessDeniedException.class)
    public ResponseEntity<ErrorResponse> accessDenied(HttpServletRequest request) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(ErrorResponse.of("UNAUTHORIZED_RECORD",
                "Imaging request was rejected", CorrelationIdFilter.current(request)));
    }

    @ExceptionHandler(ConstraintViolationException.class)
    public ResponseEntity<ErrorResponse> invalidRequest(ConstraintViolationException exception,
            HttpServletRequest request) {
        return ResponseEntity.badRequest().body(ErrorResponse.of(isIngest(request.getRequestURI()) ? "MSG-39" : "VALIDATION_FAILED",
                "Invalid imaging request", CorrelationIdFilter.current(request)));
    }

    @ExceptionHandler(org.springframework.web.multipart.MaxUploadSizeExceededException.class)
    public ResponseEntity<ErrorResponse> oversize(org.springframework.web.multipart.MaxUploadSizeExceededException exception,
            HttpServletRequest request) {
        return ResponseEntity.status(HttpStatus.PAYLOAD_TOO_LARGE).body(ErrorResponse.of(
                isIngest(request.getRequestURI()) ? "MSG-47" : "IMAGING_FILE_INVALID",
                "Invalid imaging request", CorrelationIdFilter.current(request)));
    }

    @ExceptionHandler({org.springframework.web.multipart.MultipartException.class,
            org.springframework.web.multipart.support.MissingServletRequestPartException.class})
    public ResponseEntity<ErrorResponse> multipart(Exception exception, HttpServletRequest request) {
        return ResponseEntity.status(HttpStatus.UNPROCESSABLE_ENTITY).body(ErrorResponse.of(
                isIngest(request.getRequestURI()) ? "MSG-47" : "IMAGING_FILE_INVALID",
                "Invalid imaging request", CorrelationIdFilter.current(request)));
    }

    @ExceptionHandler({HandlerMethodValidationException.class, MissingRequestHeaderException.class,
            IllegalArgumentException.class, org.springframework.http.converter.HttpMessageNotReadableException.class,
            org.springframework.web.method.annotation.MethodArgumentTypeMismatchException.class})
    public ResponseEntity<ErrorResponse> malformedRequest(Exception exception, HttpServletRequest request) {
        return ResponseEntity.badRequest().body(ErrorResponse.of(isIngest(request.getRequestURI()) ? "MSG-39" : "VALIDATION_FAILED",
                "Invalid imaging request", CorrelationIdFilter.current(request)));
    }

    @ExceptionHandler(ImagingOperationException.class)
    public ResponseEntity<ErrorResponse> operation(ImagingOperationException exception,
            HttpServletRequest request) {
        ImagingOperationOutcome outcome = exception.outcome();
        HttpStatus status = switch (outcome) {
            case UNAUTHORIZED_RECORD, RECORD_NOT_FOUND -> HttpStatus.NOT_FOUND;
            case STATE_CONFLICT, VERSION_CONFLICT, IDEMPOTENCY_CONFLICT, EVIDENCE_MISMATCH -> HttpStatus.CONFLICT;
            case FILE_INVALID -> HttpStatus.UNPROCESSABLE_ENTITY;
            case DEPENDENCY_UNAVAILABLE -> HttpStatus.SERVICE_UNAVAILABLE;
            case RECONCILIATION_REQUIRED -> HttpStatus.ACCEPTED;
        };
        String code = outcome == ImagingOperationOutcome.UNAUTHORIZED_RECORD
                || outcome == ImagingOperationOutcome.RECORD_NOT_FOUND ? "UNAUTHORIZED_RECORD"
                : outcome == ImagingOperationOutcome.FILE_INVALID ? "IMAGING_FILE_INVALID" : outcome.name();
        if (isIngest(request.getRequestURI())) {
            String fileCode = outcome == ImagingOperationOutcome.FILE_INVALID ? specificFileCode(exception) : null;
            code = fileCode != null
                    ? fileCode
                    : switch (outcome) {
                        case UNAUTHORIZED_RECORD -> "MSG-40";
                        case RECORD_NOT_FOUND -> "MSG-41";
                        case STATE_CONFLICT, VERSION_CONFLICT, IDEMPOTENCY_CONFLICT -> "MSG-42";
                        case FILE_INVALID, EVIDENCE_MISMATCH -> "MSG-47";
                        case DEPENDENCY_UNAVAILABLE -> "MSG-04";
                        case RECONCILIATION_REQUIRED -> code;
                    };
        }
        return ResponseEntity.status(status).body(ErrorResponse.of(code,
                "Imaging operation was rejected", CorrelationIdFilter.current(request)));
    }

    private static boolean isIngest(String uri) {
        return uri.startsWith("/api/v1/imaging/ingest-operations/")
                || uri.startsWith("/api/v1/imaging/requests/") && uri.contains("/ingest-operations");
    }

    /**
     * Mã riêng cho lỗi file khi ingest để FE nêu đúng nguyên nhân (vượt dung lượng, quá số file, file rỗng).
     * Không khớp thì null và giữ MSG-47 chung.
     */
    private static String specificFileCode(ImagingOperationException exception) {
        Throwable cause = exception.getCause();
        String reason = cause == null ? null : cause.getMessage();
        if (reason == null) return null;
        return switch (reason) {
            case "UNSUPPORTED_ZIP_ENTRY_TYPE" -> "IMAGING_UNSUPPORTED_ZIP_ENTRY_TYPE";
            case "BODY_TOO_LARGE" -> "IMAGING_UPLOAD_TOO_LARGE";
            case "FILE_COUNT_LIMIT_EXCEEDED" -> "IMAGING_FILE_COUNT_LIMIT_EXCEEDED";
            case "EMPTY_DICOM_FILE" -> "IMAGING_EMPTY_DICOM_FILE";
            default -> null;
        };
    }
}
