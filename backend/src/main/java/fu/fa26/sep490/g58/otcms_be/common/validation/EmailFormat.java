package fu.fa26.sep490.g58.otcms_be.common.validation;

import java.util.regex.Pattern;

/**
 * Single email format shared by every request that accepts an email (mirror of frontend lib/domain/emailFormat.ts).
 * Local part: letters/digits, with "." "_" "+" "-" only between two letters/digits (max 64 chars).
 * Domain: letter/digit labels (hyphen only inside a label) and a TLD of at least two letters.
 * No whitespace and no other symbols such as ! # $ % ' *.
 */
public final class EmailFormat {
    /** Use in Bean Validation: {@code @Pattern(regexp = EmailFormat.REGEX)}. */
    public static final String REGEX =
            "(?=.{1,64}@)[A-Za-z0-9]+(?:[._+-][A-Za-z0-9]+)*@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\\.)+[A-Za-z]{2,24}";
    public static final int MAX_LENGTH = 254;

    private static final Pattern PATTERN = Pattern.compile(REGEX);

    private EmailFormat() { }

    /** True when {@code email} (already trimmed) is within the length limit and matches the shared format. */
    public static boolean isValid(String email) {
        return email != null && email.length() <= MAX_LENGTH && PATTERN.matcher(email).matches();
    }
}
