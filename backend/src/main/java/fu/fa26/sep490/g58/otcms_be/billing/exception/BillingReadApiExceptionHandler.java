package fu.fa26.sep490.g58.otcms_be.billing.exception;

import fu.fa26.sep490.g58.otcms_be.billing.controller.BillingDetailController;
import fu.fa26.sep490.g58.otcms_be.billing.controller.BillingReadController;
import fu.fa26.sep490.g58.otcms_be.billing.controller.BillingRefundController;
import fu.fa26.sep490.g58.otcms_be.billing.controller.InvoiceController;
import fu.fa26.sep490.g58.otcms_be.billing.controller.PaymentController;
import fu.fa26.sep490.g58.otcms_be.billing.controller.PaymentWebhookController;
import fu.fa26.sep490.g58.otcms_be.common.api.ErrorResponse;
import fu.fa26.sep490.g58.otcms_be.common.web.CorrelationIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolationException;
import org.springframework.http.*;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

/** Input-shape failures of the billing controllers: malformed or unknown-enum JSON, bad path/query types, constraint violations. */
@RestControllerAdvice(assignableTypes = {BillingReadController.class, BillingDetailController.class,
        InvoiceController.class, PaymentController.class, BillingRefundController.class, PaymentWebhookController.class})
public class BillingReadApiExceptionHandler {
    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<ErrorResponse> invalid(MethodArgumentTypeMismatchException failure, HttpServletRequest request) {
        // A malformed date filter is invalid search criteria (MSG-54); other malformed parameters, e.g. ids, stay MSG-39.
        String msgCode = java.time.LocalDate.class.equals(failure.getRequiredType()) ? "MSG-54" : "MSG-39";
        return ResponseEntity.badRequest().cacheControl(CacheControl.noStore()).body(
                ErrorResponse.of(msgCode, "Invalid request parameters", CorrelationIdFilter.current(request)));
    }

    /** Unreadable body (bad JSON, unknown enum value, missing body) or a failed constraint: client error, never 500. */
    @ExceptionHandler({HttpMessageNotReadableException.class, ConstraintViolationException.class,
            HandlerMethodValidationException.class})
    public ResponseEntity<ErrorResponse> malformed(Exception failure, HttpServletRequest request) {
        return ResponseEntity.badRequest().cacheControl(CacheControl.noStore()).body(
                ErrorResponse.of("VALIDATION_FAILED", "The billing request could not be completed",
                        CorrelationIdFilter.current(request)));
    }
}
