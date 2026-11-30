package fu.fa26.sep490.g58.otcms_be.clinical.service;

import fu.fa26.sep490.g58.otcms_be.clinical.exception.ClinicalOperationException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;

/**
 * Quy tắc ngày tái khám dự kiến (UC42 / UC-38): không đặt ngày ở quá khứ theo giờ phòng khám và không đặt
 * quá xa trong tương lai (ngày ảo như năm 9999 bị từ chối bằng MSG-39).
 * Ngày đã lưu từ trước được giữ nguyên khi không đổi, nên lượt cũ vẫn sửa được các mục khác.
 */
public final class ClinicalFollowUpDateRule {
    private static final ZoneId CLINIC_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final int MAX_YEARS_AHEAD = 5;

    private ClinicalFollowUpDateRule() { }

    public static void requireNotPastWhenChanged(LocalDate requested, LocalDate stored, Instant now) {
        if (requested == null || requested.equals(stored)) return;
        LocalDate today = LocalDate.ofInstant(now, CLINIC_ZONE);
        if (requested.isBefore(today) || requested.isAfter(today.plusYears(MAX_YEARS_AHEAD))) {
            throw new ClinicalOperationException("MSG-39");
        }
    }
}
