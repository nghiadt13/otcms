package fu.fa26.sep490.g58.otcms_be.visit.exception;

import fu.fa26.sep490.g58.otcms_be.common.api.ErrorResponse;
import fu.fa26.sep490.g58.otcms_be.visit.controller.MyVisitController;
import fu.fa26.sep490.g58.otcms_be.visit.controller.ReceptionVisitQueryController;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

/**
 * Visit-list read endpoints that {@link VisitApiExceptionHandler} does not cover: a bad page, size, status or id
 * must come back as the visit module's 400 body instead of an unhandled {@link VisitOperationException} (500).
 * Access denial is deliberately not handled here, so it keeps the common 403 fallback.
 */
@RestControllerAdvice(assignableTypes = {MyVisitController.class, ReceptionVisitQueryController.class})
public class VisitReadApiExceptionHandler {
    private final VisitApiExceptionHandler delegate = new VisitApiExceptionHandler();

    @ExceptionHandler(VisitOperationException.class)
    public ResponseEntity<ErrorResponse> operation(VisitOperationException exception, HttpServletRequest request) {
        return delegate.handle(exception, request);
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<ErrorResponse> invalidParam(MethodArgumentTypeMismatchException exception,
            HttpServletRequest request) {
        return delegate.invalidPathOrQueryParam(exception, request);
    }

    @ExceptionHandler(MissingServletRequestParameterException.class)
    public ResponseEntity<ErrorResponse> missingParam(MissingServletRequestParameterException exception,
            HttpServletRequest request) {
        return delegate.missingParam(exception, request);
    }
}
