package fu.fa26.sep490.g58.otcms_be.common.validation;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.LocalDate;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class PhoneAndBirthDateTest {

    @ParameterizedTest
    @ValueSource(strings = {"0912345678", "091 234 5678", "(091) 234-5678", "+84912345678", "84912345678", "0084912345678"})
    void acceptsVietnameseMobile(String value) {
        assertTrue(PhoneFormat.isValidMobile(value));
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "--------", "12345678", "1234567890", "0123456", "0112345678", "09123456789",
            "abc0912345678", "+1 912 345 6789", "+84(0)912-345-678", "0912!345678"})
    void rejectsOddOrWrongPhone(String value) {
        assertFalse(PhoneFormat.isValidMobile(value));
    }

    @Test
    void storesMobileAsE164() {
        assertEquals("+84912345678", PhoneFormat.toE164Mobile("0912 345 678"));
        assertNull(PhoneFormat.toE164Mobile("12345678"));
        assertNull(PhoneFormat.toE164Mobile(null));
    }

    @ParameterizedTest
    @ValueSource(strings = {"0912345678", "02838221234", "1900 1234", "18006868"})
    void acceptsHotline(String value) {
        assertTrue(PhoneFormat.isValidHotline(value));
    }

    @ParameterizedTest
    @ValueSource(strings = {"----", "1234", "0000000000", "190012", "abc"})
    void rejectsHotline(String value) {
        assertFalse(PhoneFormat.isValidHotline(value));
    }

    @Test
    void birthDateWindow() {
        LocalDate today = LocalDate.of(2026, 11, 30);
        assertTrue(BirthDateRule.isValid(LocalDate.of(1990, 5, 20), today));
        assertTrue(BirthDateRule.isValid(today, today));
        assertTrue(BirthDateRule.isValid(today.minusYears(120), today));
        assertFalse(BirthDateRule.isValid(today.plusDays(1), today));
        assertFalse(BirthDateRule.isValid(today.minusYears(120).minusDays(1), today));
        assertFalse(BirthDateRule.isValid(LocalDate.of(1, 1, 1), today));
        assertFalse(BirthDateRule.isValid(null, today));
    }
}
