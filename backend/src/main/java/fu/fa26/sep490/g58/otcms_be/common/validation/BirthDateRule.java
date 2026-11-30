package fu.fa26.sep490.g58.otcms_be.common.validation;

import java.time.LocalDate;

/** Birth date rule (mirror of frontend lib/domain/dateRules.ts): not null, not after today, at most 120 years old. */
public final class BirthDateRule {
    public static final int MAX_AGE_YEARS = 120;

    private BirthDateRule() { }

    public static boolean isValid(LocalDate dob, LocalDate today) {
        return dob != null && !dob.isAfter(today) && !dob.isBefore(today.minusYears(MAX_AGE_YEARS));
    }
}
