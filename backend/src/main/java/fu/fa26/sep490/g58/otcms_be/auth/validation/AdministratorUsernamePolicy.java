package fu.fa26.sep490.g58.otcms_be.auth.validation;

/**
 * Bounds indexed usernames without normalizing existing case or printable characters. Whitespace is rejected
 * everywhere (a name with leading/trailing/inner spaces could never be typed back at sign-in). The admin forms
 * apply the stricter 4-30 lowercase/digit/"."/"_" rule; the server stays lenient so existing accounts keep working.
 */
public final class AdministratorUsernamePolicy {
    public static final int MAX_LENGTH = 64;

    private AdministratorUsernamePolicy() { }

    public static boolean isValid(String username) {
        return username != null && !username.isBlank() && username.length() <= MAX_LENGTH
                && username.codePoints().noneMatch(codePoint -> Character.isISOControl(codePoint)
                        || Character.isWhitespace(codePoint) || Character.isSpaceChar(codePoint)
                        || Character.getType(codePoint) == Character.SURROGATE);
    }
}
