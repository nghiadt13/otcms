package fu.fa26.sep490.g58.otcms_be.clinical.service;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import fu.fa26.sep490.g58.otcms_be.clinical.exception.ClinicalOperationException;
import java.time.Instant;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;

class ClinicalFollowUpDateRuleTest {
    // 2026-11-03 18:00 UTC là 2026-11-04 01:00 giờ Việt Nam: ngày "hôm nay" của phòng khám là 04/11.
    private final Instant now = Instant.parse("2026-11-03T18:00:00Z");

    @Test
    void nullDateIsAllowed() {
        assertDoesNotThrow(() -> ClinicalFollowUpDateRule.requireNotPastWhenChanged(null, null, now));
    }

    @Test
    void todayInClinicZoneIsAllowed() {
        assertDoesNotThrow(() -> ClinicalFollowUpDateRule.requireNotPastWhenChanged(LocalDate.of(2026, 11, 4), null, now));
    }

    @Test
    void yesterdayInClinicZoneIsRejectedWhenChanged() {
        var error = assertThrows(ClinicalOperationException.class,
                () -> ClinicalFollowUpDateRule.requireNotPastWhenChanged(LocalDate.of(2026, 11, 3), null, now));
        assertEquals("MSG-39", error.code());
    }

    @Test
    void storedPastDateIsKeptWhenUnchanged() {
        var stored = LocalDate.of(2026, 10, 1);
        assertDoesNotThrow(() -> ClinicalFollowUpDateRule.requireNotPastWhenChanged(stored, stored, now));
    }
}
