package fu.fa26.sep490.g58.otcms_be.staff.exception;

import fu.fa26.sep490.g58.otcms_be.common.api.ErrorResponse;
import fu.fa26.sep490.g58.otcms_be.common.web.CorrelationIdFilter;
import fu.fa26.sep490.g58.otcms_be.staff.controller.AdminDoctorProfileController;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolationException;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.MultipartException;

/**
 * Input-hardening advice for the staff controllers: malformed JSON, wrong value types (text in a number, bad date,
 * unknown UUID), missing request parameters, bean-validation failures, parameter-level constraint violations (page,
 * size, search text) and broken multipart bodies answer 400 VALIDATION_FAILED with the standard error body, never a 500.
 * Rules that live in the services keep their own MSG codes (MSG-22 profile, MSG-34 schedule).
 */
@RestControllerAdvice(basePackageClasses = AdminDoctorProfileController.class)
@Order(Ordered.HIGHEST_PRECEDENCE + 100)
public class StaffInputExceptionHandler {
    @ExceptionHandler({HttpMessageNotReadableException.class, MethodArgumentNotValidException.class,
            MethodArgumentTypeMismatchException.class, MissingServletRequestParameterException.class,
            ConstraintViolationException.class, HandlerMethodValidationException.class})
    public ResponseEntity<ErrorResponse> invalidInput(Exception ignored, HttpServletRequest request) {
        return ResponseEntity.badRequest().body(ErrorResponse.of("VALIDATION_FAILED",
                "Staff request could not be completed", CorrelationIdFilter.current(request)));
    }

    /** A multipart body that cannot be parsed is a client error; an oversized photo keeps its 413 / MSG-22 answer. */
    @ExceptionHandler(MultipartException.class)
    public ResponseEntity<ErrorResponse> invalidMultipart(MultipartException exception, HttpServletRequest request) {
        if (exception instanceof MaxUploadSizeExceededException) {
            return ResponseEntity.status(413).body(ErrorResponse.of("MSG-22",
                    "Staff photo exceeds the maximum allowed size", CorrelationIdFilter.current(request)));
        }
        return ResponseEntity.badRequest().body(ErrorResponse.of("VALIDATION_FAILED",
                "Staff request could not be completed", CorrelationIdFilter.current(request)));
    }
}
