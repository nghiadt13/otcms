package fu.fa26.sep490.g58.otcms_be.staff.service.impl;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class DoctorProfileInputRulesTest {
    private static boolean valid(String name, String photo, String contact, String specialties, String qualifications,
            String biography, String consultation) {
        return DoctorProfileInputRules.isValid(name, photo, contact, specialties, qualifications, biography,
                consultation, null, null);
    }

    @Test
    void acceptsRealisticProfileAndEmptyOptionalFields() {
        assertTrue(valid("BS. Nguyễn Minh Quân", "https://cdn.example.com/a.jpg", "0901234567",
                "Chấn thương chỉnh hình, khám tổng quát", "Thạc sĩ - Bác sĩ Nội trú", "Hơn 12 năm.", ""));
        assertTrue(valid("Dr. Minh", null, null, null, null, null, null));
        assertTrue(valid("Dr Minh", "  ", "  ", "  ", "", "", ""));
        assertTrue(valid("Dr Minh", null, "doctor@example.com", "Cột sống,", null, null, null));
    }

    @ParameterizedTest
    @ValueSource(strings = {"1", "123", "@@", "Dr 01", "A"})
    void rejectsNamesThatAreNotPersonNames(String name) {
        assertFalse(valid(name, null, null, null, null, null, null));
    }

    @ParameterizedTest
    @ValueSource(strings = {"abc", "....", "xyz", "--------", "12345678", "a@b.c"})
    void rejectsContactsThatAreNeitherMobileNorEmail(String contact) {
        assertFalse(valid("Dr Minh", null, contact, null, null, null, null));
    }

    @ParameterizedTest
    @ValueSource(strings = {"https://", "http://a b", "https://.", "ftp://a.com/x", "/api/v1/x", "https://localhost/x"})
    void rejectsPhotoUrlsThatAreNotHttpUrls(String url) {
        assertFalse(valid("Dr Minh", url, null, null, null, null, null));
    }

    @Test
    void rejectsOversizedTextAndStraySpecialties() {
        assertFalse(valid("Dr Minh", null, null, null, "q".repeat(201), null, null));
        assertFalse(valid("Dr Minh", null, null, null, null, "b".repeat(2001), null));
        assertFalse(valid("Dr Minh", null, null, null, null, null, "c".repeat(1001)));
        assertFalse(valid("Dr Minh", null, null, "d".repeat(501), null, null, null));
        assertFalse(valid("Dr Minh", null, null, "Nội, Nội, ???", null, null, null));
        assertTrue(valid("Dr Minh", null, null, null, "q".repeat(200), "b".repeat(2000), "c".repeat(1000)));
    }

    @Test
    void unchangedStoredContactAndPhotoPathAreAcceptedAsIs() {
        assertFalse(valid("Dr Minh", "/api/v1/staff-profiles/x/photo", "bs.quan@localhost", null, null, null, null));
        assertTrue(DoctorProfileInputRules.isValid("Dr Minh", "/api/v1/staff-profiles/x/photo", "bs.quan@localhost",
                null, null, null, null, "/api/v1/staff-profiles/x/photo", "bs.quan@localhost"));
    }
}
