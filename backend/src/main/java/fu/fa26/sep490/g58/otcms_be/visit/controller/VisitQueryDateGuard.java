package fu.fa26.sep490.g58.otcms_be.visit.controller;

import fu.fa26.sep490.g58.otcms_be.visit.exception.VisitOperationException;
import java.time.LocalDate;

/** Rejects absurd {@code date} query values (year +999999999 and the like) before they reach SQL or instant maths. */
final class VisitQueryDateGuard {
    private static final int MIN_YEAR = 2000;
    private static final int MAX_YEAR = 2200;

    private VisitQueryDateGuard() { }

    /** Returns the date unchanged when its year is plausible for a clinic; VALIDATION_FAILED (400) otherwise. */
    static LocalDate require(LocalDate date) {
        if (date != null && (date.getYear() < MIN_YEAR || date.getYear() > MAX_YEAR)) {
            throw new VisitOperationException("VALIDATION_FAILED");
        }
        return date;
    }
}
