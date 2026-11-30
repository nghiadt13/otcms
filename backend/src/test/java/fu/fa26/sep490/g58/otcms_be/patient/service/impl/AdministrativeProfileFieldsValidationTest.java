package fu.fa26.sep490.g58.otcms_be.patient.service.impl;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

import fu.fa26.sep490.g58.otcms_be.auth.service.PatientProfileDirectory.ProfileRecord;
import fu.fa26.sep490.g58.otcms_be.patient.exception.PatientProfileException;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/** Phone, birth date and address rules shared by reception, own profile and dependent writes. */
class AdministrativeProfileFieldsValidationTest {
    private static final LocalDate TODAY = LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh"));
    private static final LocalDate DOB = LocalDate.of(1990, 5, 17);

    private static ProfileRecord record(String phone, LocalDate dob, String address, boolean creating) {
        return AdministrativeProfileFields.record(UUID.randomUUID(), null, "Nguyen An", phone, "PATIENT", dob, "MALE",
                address, null, null, 0L, creating, false);
    }

    private static List<String> failedFields(String phone, LocalDate dob, String address, boolean creating) {
        var thrown = assertThrows(PatientProfileException.class, () -> record(phone, dob, address, creating));
        return thrown.fieldErrors().stream().map(error -> error.field()).toList();
    }

    @ParameterizedTest
    @ValueSource(strings = {"0912345678", "+84 912-345-678", "+84 (912) 345 678", "0084912345678", "84912345678"})
    void vietnameseMobileIsStoredAsPlus84(String raw) {
        assertEquals("+84912345678", record(raw, DOB, "Ha Noi", true).phoneCanonical());
    }

    @ParameterizedTest
    @ValueSource(strings = {"12345678", "1234567890", "0123456", "0000000000", "0123456789", "+14155550123",
            "+33612345678", "0212345678", "0912x345678", "abc"})
    void nonMobileOrForeignPhoneIsRejected(String raw) {
        assertEquals(List.of("phone"), failedFields(raw, DOB, "Ha Noi", true));
    }

    @Test
    void canonicalPhoneKeepsNullAndRejectsBlank() {
        assertNull(AdministrativeProfileFields.canonicalPhone(null));
        assertNull(AdministrativeProfileFields.canonicalPhone("   "));
        assertEquals("+84332345678", AdministrativeProfileFields.canonicalPhone("0332345678"));
    }

    @Test
    void birthDateMustNotBeFutureOrOlderThan120Years() {
        record("0912345678", TODAY, "Ha Noi", true);
        record("0912345678", TODAY.minusYears(120), "Ha Noi", true);
        assertEquals(List.of("dateOfBirth"), failedFields("0912345678", TODAY.plusDays(1), "Ha Noi", true));
        assertEquals(List.of("dateOfBirth"),
                failedFields("0912345678", TODAY.minusYears(120).minusDays(1), "Ha Noi", true));
        assertEquals(List.of("dateOfBirth"), failedFields("0912345678", LocalDate.of(1, 1, 1), "Ha Noi", true));
        assertEquals(List.of("dateOfBirth"), failedFields("0912345678", null, "Ha Noi", true));
    }

    @Test
    void addressIsLimitedTo255CharactersOnCreateAndUpdate() {
        record("0912345678", DOB, "a".repeat(255), true);
        record("0912345678", DOB, "a".repeat(255), false);
        assertEquals(List.of("address"), failedFields("0912345678", DOB, "a".repeat(256), true));
        assertEquals(List.of("address"), failedFields("0912345678", DOB, "a".repeat(256), false));
        assertEquals(List.of("address"), failedFields("0912345678", DOB, "  ", true));
        record("0912345678", DOB, null, false);
    }
}
