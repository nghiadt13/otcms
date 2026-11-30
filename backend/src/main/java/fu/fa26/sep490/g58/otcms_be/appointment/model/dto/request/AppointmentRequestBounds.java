package fu.fa26.sep490.g58.otcms_be.appointment.model.dto.request;

import java.time.DateTimeException;
import java.time.OffsetDateTime;
import java.util.function.Supplier;

/**
 * Đọc thời điểm do client gửi và giới hạn năm: năm ảo (ví dụ +999999999) làm tràn phép đổi múi giờ hoặc
 * vượt miền timestamp của PostgreSQL và lộ ra thành 500. Mọi giá trị hỏng (ngày không tồn tại, năm lệch)
 * được đổi thành IllegalArgumentException để Jackson bọc thành HttpMessageNotReadableException, tức 400.
 */
final class AppointmentRequestBounds {
    private static final int MIN_YEAR = 1900;
    private static final int MAX_YEAR = 2200;

    private AppointmentRequestBounds() { }

    static OffsetDateTime parse(Supplier<OffsetDateTime> reader) {
        OffsetDateTime value;
        try {
            value = reader.get();
        } catch (DateTimeException invalid) {
            throw new IllegalArgumentException("Invalid date-time", invalid);
        }
        if (value != null && (value.getYear() < MIN_YEAR || value.getYear() > MAX_YEAR)) {
            throw new IllegalArgumentException("Date-time out of supported range");
        }
        return value;
    }
}
