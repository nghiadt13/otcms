package fu.fa26.sep490.g58.otcms_be.visit.exception;

import fu.fa26.sep490.g58.otcms_be.common.api.ErrorResponse;
import fu.fa26.sep490.g58.otcms_be.common.web.CorrelationIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import java.sql.SQLException;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.TransactionException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

@RestControllerAdvice(assignableTypes = {
        fu.fa26.sep490.g58.otcms_be.visit.controller.WalkInVisitController.class,
        fu.fa26.sep490.g58.otcms_be.visit.controller.WalkInVisitLifecycleController.class,
        fu.fa26.sep490.g58.otcms_be.visit.controller.VisitCareAssignmentController.class,
        fu.fa26.sep490.g58.otcms_be.visit.controller.VisitRoomAdminController.class,
        fu.fa26.sep490.g58.otcms_be.visit.controller.StaffRoomQueryController.class,
        fu.fa26.sep490.g58.otcms_be.visit.controller.VisitReceptionReadController.class,
        fu.fa26.sep490.g58.otcms_be.visit.controller.QueueRoomController.class,
        fu.fa26.sep490.g58.otcms_be.visit.controller.ServiceWorklistController.class,
        fu.fa26.sep490.g58.otcms_be.visit.controller.VisitExamQueueController.class,
        fu.fa26.sep490.g58.otcms_be.visit.controller.VisitLifecycleController.class
})
@Order(Ordered.HIGHEST_PRECEDENCE)
public class VisitApiExceptionHandler {
    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ErrorResponse> denied(AccessDeniedException exception, HttpServletRequest request) {
        if (!isRoomAdmin(request.getRequestURI())) throw exception;
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(ErrorResponse.of("MSG-50", "Access denied",
                CorrelationIdFilter.current(request)));
    }

    @ExceptionHandler(VisitOperationException.class)
    public ResponseEntity<ErrorResponse> handle(VisitOperationException exception, HttpServletRequest request) {
        HttpStatus status = switch (exception.code()) {
            case "MSG-40" -> HttpStatus.FORBIDDEN;
            case "MSG-41", "MSG-50" -> HttpStatus.NOT_FOUND;
            case "MSG-42" -> HttpStatus.CONFLICT;
            case "ACCESS_DENIED" -> HttpStatus.FORBIDDEN;
            case "RESOURCE_NOT_FOUND", "ROOM_NOT_FOUND" -> HttpStatus.NOT_FOUND;
            case "IDEMPOTENCY_CONFLICT", "VISIT_LINK_CONFLICT", "VISIT_CAPACITY_NOT_AVAILABLE",
                    "VISIT_CARE_NOT_CHANGEABLE", "SLOT_UNAVAILABLE", "DUPLICATE_ROOM_CODE",
                    "ROOM_HAS_ACTIVE_RESERVATIONS", "VISIT_CANCELLATION_NOT_ALLOWED",
                    "VISIT_RECEPTION_QUEUE_CONFLICT", "DOCTOR_NOT_ON_SHIFT", "PATIENT_HAS_OPEN_VISIT" ->
                HttpStatus.CONFLICT;
            case "VISIT_EXAM_STATE_CONFLICT", "VISIT_COMPLETION_NOT_ALLOWED", "VISIT_CARE_NOT_STARTABLE" ->
                HttpStatus.CONFLICT;
            case "VISIT_CARE_STEP_NOT_CONFIGURED" -> HttpStatus.SERVICE_UNAVAILABLE;
            case "DEPENDENCY_UNAVAILABLE" -> HttpStatus.SERVICE_UNAVAILABLE;
            default -> HttpStatus.BAD_REQUEST;
        };
        String code = isRoomAdmin(request.getRequestURI()) ? roomCode(exception.code()) : exception.code();
        return ResponseEntity.status(status).body(ErrorResponse.of(code, "Visit command was rejected",
                CorrelationIdFilter.current(request)));
    }

    @ExceptionHandler(VisitCapacityConflictException.class)
    public ResponseEntity<ErrorResponse> capacityConflict(VisitCapacityConflictException exception,
            HttpServletRequest request) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(ErrorResponse.of(exception.code(),
                "Visit capacity is unavailable; coordinate the visit before continuing",
                CorrelationIdFilter.current(request)));
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ErrorResponse> malformed(HttpMessageNotReadableException exception,
            HttpServletRequest request) {
        String code = isRoomAdmin(request.getRequestURI()) ? "MSG-62" : usesMsgCodes(request.getRequestURI()) ? "MSG-39" : "VALIDATION_FAILED";
        return ResponseEntity.badRequest().body(ErrorResponse.of(code, "Invalid request body",
                CorrelationIdFilter.current(request)));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ErrorResponse> invalidRequest(MethodArgumentNotValidException exception,
            HttpServletRequest request) {
        String code = isRoomAdmin(request.getRequestURI()) ? "MSG-62" : usesMsgCodes(request.getRequestURI()) ? "MSG-39" : "VALIDATION_FAILED";
        return ResponseEntity.badRequest().body(ErrorResponse.of(code, "Invalid request body",
                CorrelationIdFilter.current(request)));
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<ErrorResponse> invalidPathOrQueryParam(MethodArgumentTypeMismatchException exception,
            HttpServletRequest request) {
        String uri = request.getRequestURI();
        String code = isRoomAdmin(uri) ? "MSG-62"
                : (usesMsgCodes(uri) || uri.startsWith("/api/v1/public/queue/")) ? "MSG-39" : "VALIDATION_FAILED";
        return ResponseEntity.badRequest().body(ErrorResponse.of(code, "Invalid request parameter",
                CorrelationIdFilter.current(request)));
    }

    /** A required query parameter (for example the queue stage) is absent: same 400 contract as a malformed one. */
    @ExceptionHandler(MissingServletRequestParameterException.class)
    public ResponseEntity<ErrorResponse> missingParam(MissingServletRequestParameterException exception,
            HttpServletRequest request) {
        String uri = request.getRequestURI();
        String code = isRoomAdmin(uri) ? "MSG-62"
                : (usesMsgCodes(uri) || uri.startsWith("/api/v1/public/queue/")) ? "MSG-39" : "VALIDATION_FAILED";
        return ResponseEntity.badRequest().body(ErrorResponse.of(code, "Missing request parameter",
                CorrelationIdFilter.current(request)));
    }

    @ExceptionHandler({DataAccessException.class, TransactionException.class})
    public ResponseEntity<ErrorResponse> databaseFailure(RuntimeException exception, HttpServletRequest request) {
        String sqlState = findSqlState(exception);
        if ("23P01".equals(sqlState)) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(ErrorResponse.of("SLOT_UNAVAILABLE",
                    "The requested appointment slot is no longer available", CorrelationIdFilter.current(request)));
        }
        String code = isRoomAdmin(request.getRequestURI()) || usesMsgCodes(request.getRequestURI())
                || request.getRequestURI().startsWith("/api/v1/public/queue/") ? "MSG-04" : "DEPENDENCY_UNAVAILABLE";
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(ErrorResponse.of(code,
                "A required database operation is temporarily unavailable", CorrelationIdFilter.current(request)));
    }

    private static boolean isRoomAdmin(String uri) {
        return uri.startsWith("/api/v1/admin/visit-rooms");
    }

    private static String roomCode(String code) {
        return switch (code) {
            case "DUPLICATE_ROOM_CODE" -> "MSG-92";
            case "ROOM_HAS_ACTIVE_RESERVATIONS" -> "MSG-64";
            case "ROOM_NOT_FOUND", "ACCESS_DENIED" -> "MSG-50";
            case "VALIDATION_FAILED" -> "MSG-62";
            case "DEPENDENCY_UNAVAILABLE" -> "MSG-04";
            default -> code;
        };
    }

    /** Queue and lifecycle endpoints report their errors with R3 MSG codes. */
    private static boolean usesMsgCodes(String uri) {
        return uri.startsWith("/api/v1/queue/") || uri.endsWith("/returns") || uri.endsWith("/attending-doctor-transfers")
                || uri.endsWith("/room-transfers") || uri.endsWith("/walk-in-suggestions")
                || uri.endsWith("/return-candidate");
    }

    private static String findSqlState(Throwable failure) {
        for (Throwable cause = failure; cause != null; cause = cause.getCause()) {
            if (cause instanceof SQLException sqlException) {
                for (SQLException next = sqlException; next != null; next = next.getNextException()) {
                    if ("23P01".equals(next.getSQLState())) return "23P01";
                }
            }
        }
        return null;
    }
}
