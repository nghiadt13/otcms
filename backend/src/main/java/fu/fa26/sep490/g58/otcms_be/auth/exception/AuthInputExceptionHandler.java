package fu.fa26.sep490.g58.otcms_be.auth.exception;

import fu.fa26.sep490.g58.otcms_be.auth.controller.PasswordRecoveryController;
import fu.fa26.sep490.g58.otcms_be.common.api.ErrorResponse;
import fu.fa26.sep490.g58.otcms_be.common.web.CorrelationIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolationException;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

/**
 * Input-hardening advice for the auth controllers: malformed JSON, wrong value types (text in a number, unknown enum or
 * UUID), missing request parameters and parameter-level constraint violations answer 400 with the standard error body
 * instead of falling through to the framework default (or to a 500 for ConstraintViolationException). The code follows
 * {@link AuthExceptionHandler}: MSG-08 for the password-recovery endpoints, VALIDATION_FAILED elsewhere. The
 * account-management controllers keep their own advice (higher precedence), so they are not affected.
 */
@RestControllerAdvice(basePackageClasses = PasswordRecoveryController.class)
@Order(Ordered.HIGHEST_PRECEDENCE + 100)
public class AuthInputExceptionHandler {
    @ExceptionHandler({HttpMessageNotReadableException.class, MethodArgumentTypeMismatchException.class,
            MissingServletRequestParameterException.class, ConstraintViolationException.class,
            HandlerMethodValidationException.class})
    public ResponseEntity<ErrorResponse> invalidInput(Exception ignored, HttpServletRequest request) {
        String path = request.getRequestURI();
        boolean passwordRecovery = path.endsWith("/forgot-password") || path.endsWith("/reset-password")
                || path.endsWith("/change-password");
        return ResponseEntity.badRequest().body(ErrorResponse.of(passwordRecovery ? "MSG-08" : "VALIDATION_FAILED",
                "Authentication request could not be completed", CorrelationIdFilter.current(request)));
    }
}
