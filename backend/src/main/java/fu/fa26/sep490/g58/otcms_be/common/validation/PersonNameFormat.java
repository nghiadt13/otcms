package fu.fa26.sep490.g58.otcms_be.common.validation;

import java.util.regex.Pattern;

/**
 * Person full-name format shared by registration and patient profiles (mirror of frontend lib/domain/personNameFormat.ts).
 * Starts with a letter; then letters (any script, so Vietnamese diacritics pass), combining marks, spaces and . ' - only.
 * Digits and symbols such as ! @ # $ % are rejected. Callers pass a trimmed, whitespace-collapsed name.
 */
public final class PersonNameFormat {
    public static final String REGEX = "\\p{L}[\\p{L}\\p{M} .'’-]*";
    public static final int MIN_LENGTH = 2;
    public static final int MAX_LENGTH = 100;

    private static final Pattern PATTERN = Pattern.compile(REGEX);

    private PersonNameFormat() { }

    public static boolean isValid(String name) {
        if (name == null) return false;
        int length = name.codePointCount(0, name.length());
        return length >= MIN_LENGTH && length <= MAX_LENGTH && PATTERN.matcher(name).matches();
    }
}
