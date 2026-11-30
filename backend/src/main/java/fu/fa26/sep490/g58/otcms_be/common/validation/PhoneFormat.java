package fu.fa26.sep490.g58.otcms_be.common.validation;

import java.util.regex.Pattern;

/**
 * Phone format shared by profiles, staff and clinic contact (mirror of frontend lib/domain/phoneFormat.ts).
 * Vietnamese mobile: 10 digits starting 03/05/07/08/09; "+84", "84", "0084" or leading "0" all normalise to
 * the domestic form. Only digits, whitespace, ". - ( )" and a leading "+" are accepted.
 */
public final class PhoneFormat {
    private static final Pattern ALLOWED_CHARS = Pattern.compile("\\+?[\\d\\s().-]+");
    private static final Pattern MOBILE = Pattern.compile("0[35789]\\d{8}");
    private static final Pattern LANDLINE = Pattern.compile("02\\d{8,9}");
    private static final Pattern SERVICE_LINE = Pattern.compile("1[89]00\\d{4,6}");

    private PhoneFormat() { }

    /** Domestic form "0xxxxxxxxx", or null when the text has odd characters, no digits or a foreign country code. */
    public static String toDomestic(String raw) {
        if (raw == null) return null;
        String text = raw.trim();
        if (!ALLOWED_CHARS.matcher(text).matches()) return null;
        String digits = text.replaceAll("\\D", "");
        if (digits.isEmpty()) return null;
        if (text.startsWith("+") || digits.startsWith("00")) {
            digits = digits.replaceFirst("^00", "");
            if (!digits.startsWith("84")) return null;
            return "0" + digits.substring(2);
        }
        if (digits.startsWith("84") && digits.length() == 11) return "0" + digits.substring(2);
        return digits;
    }

    public static boolean isValidMobile(String raw) {
        String phone = toDomestic(raw);
        return phone != null && MOBILE.matcher(phone).matches();
    }

    /** Stored form "+84xxxxxxxxx" for a valid mobile, else null. */
    public static String toE164Mobile(String raw) {
        String phone = toDomestic(raw);
        return phone != null && MOBILE.matcher(phone).matches() ? "+84" + phone.substring(1) : null;
    }

    /** Public clinic contact line: mobile, landline or 1800/1900 service line. */
    public static boolean isValidHotline(String raw) {
        String phone = toDomestic(raw);
        return phone != null
                && (MOBILE.matcher(phone).matches()
                        || LANDLINE.matcher(phone).matches()
                        || SERVICE_LINE.matcher(phone).matches());
    }
}
