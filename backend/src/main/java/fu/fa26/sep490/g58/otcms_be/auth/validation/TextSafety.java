package fu.fa26.sep490.g58.otcms_be.auth.validation;

/**
 * Guards free text against characters that PostgreSQL cannot store or compare. A JSON string or a query parameter
 * (%00) can carry U+0000; sent to a text column or query parameter it fails in the database and would surface as a 500,
 * so such input is rejected as a validation error before it reaches the repository.
 */
public final class TextSafety {
    private TextSafety() { }

    public static boolean hasNul(String text) {
        return text != null && text.indexOf('\0') >= 0;
    }
}
