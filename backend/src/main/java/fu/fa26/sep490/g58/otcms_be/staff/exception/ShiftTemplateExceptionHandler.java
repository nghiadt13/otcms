package fu.fa26.sep490.g58.otcms_be.staff.exception;

import fu.fa26.sep490.g58.otcms_be.common.api.ErrorResponse;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
public class ShiftTemplateExceptionHandler {
    @ExceptionHandler(ShiftTemplateException.class)
    public ResponseEntity<ErrorResponse> handle(ShiftTemplateException ex) {
        HttpStatus status = switch (ex.reason()) {
            case INVALID -> HttpStatus.BAD_REQUEST;
            case NOT_FOUND -> HttpStatus.NOT_FOUND;
            case CONFLICT -> HttpStatus.CONFLICT;
        };
        return ResponseEntity.status(status).body(ErrorResponse.of(ex.reason().name(),
                "Không thể cập nhật cấu hình ca", UUID.randomUUID().toString()));
    }
}
