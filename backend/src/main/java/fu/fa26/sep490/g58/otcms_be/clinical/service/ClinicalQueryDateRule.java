package fu.fa26.sep490.g58.otcms_be.clinical.service;

import fu.fa26.sep490.g58.otcms_be.clinical.exception.ClinicalOperationException;
import java.time.LocalDate;

/** Chặn ngày lọc ảo (ví dụ năm 999999999) trước khi đổi sang Instant hoặc truy vấn cơ sở dữ liệu; vi phạm trả MSG-39. */
public final class ClinicalQueryDateRule {
    private static final int MIN_YEAR = 1900;
    private static final int MAX_YEAR = 2200;

    private ClinicalQueryDateRule() { }

    public static void requireSane(LocalDate date) {
        if (date != null && (date.getYear() < MIN_YEAR || date.getYear() > MAX_YEAR)) {
            throw new ClinicalOperationException("MSG-39");
        }
    }
}
