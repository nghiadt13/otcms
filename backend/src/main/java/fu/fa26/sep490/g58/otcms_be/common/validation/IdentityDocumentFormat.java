package fu.fa26.sep490.g58.otcms_be.common.validation;

import java.util.regex.Pattern;

/**
 * Identity document number format by document type (mirror of frontend lib/domain/identityDocumentFormat.ts).
 * CCCD is exactly 12 digits; personal ID and passport are 6-20 letters/digits. No spaces or symbols.
 */
public final class IdentityDocumentFormat {
    private static final Pattern CCCD = Pattern.compile("\\d{12}");
    private static final Pattern OTHER = Pattern.compile("[A-Za-z0-9]{6,20}");

    private IdentityDocumentFormat() { }

    /** {@code number} is trimmed and non-blank; {@code type} is one of CCCD, PERSONAL_ID, PASSPORT. */
    public static boolean isValid(String type, String number) {
        if (number == null || type == null) return false;
        return ("CCCD".equals(type) ? CCCD : OTHER).matcher(number).matches();
    }
}
