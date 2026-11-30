package fu.fa26.sep490.g58.otcms_be.staff.service.impl;

import fu.fa26.sep490.g58.otcms_be.auth.validation.TextSafety;
import fu.fa26.sep490.g58.otcms_be.common.validation.EmailFormat;
import fu.fa26.sep490.g58.otcms_be.common.validation.PersonNameFormat;
import fu.fa26.sep490.g58.otcms_be.common.validation.PhoneFormat;
import java.net.URI;
import java.net.URISyntaxException;
import java.util.regex.Pattern;

/**
 * Input rules for the admin doctor-profile endpoints (create and edit). Same limits as the staff-profile form
 * (StaffProfileAdminService) and the frontend (staffProfileFieldRules.ts): name 100, contact 100, qualifications 200,
 * biography 2000, consultation information 1000, specialties 500.
 * A value that is unchanged from what is already stored is accepted as is, so old rows (demo data, uploaded-photo
 * paths) can still be saved without touching that field.
 */
final class DoctorProfileInputRules {
    static final int CONTACT_MAX = 100;
    static final int QUALIFICATIONS_MAX = 200;
    static final int BIOGRAPHY_MAX = 2000;
    static final int CONSULTATION_MAX = 1000;
    static final int SPECIALTIES_MAX = 500;
    static final int SPECIALTY_ITEM_MAX = 100;
    static final int PHOTO_URL_MAX = 2048;

    /** One specialty in the comma-separated text: starts with a letter/digit; no stray symbols such as ? ! @ #. */
    private static final Pattern SPECIALTY_ITEM = Pattern.compile("[\\p{L}\\p{N}][\\p{L}\\p{N}\\p{M} .'’()/+-]*");

    private DoctorProfileInputRules() { }

    /** All fields as typed by the admin; null/blank optional fields are fine. Stored values may be null. */
    static boolean isValid(String fullName, String photoUrl, String workContact, String specialties,
            String qualifications, String biography, String consultationInformation,
            String storedPhotoUrl, String storedWorkContact) {
        return validName(fullName)
                && validPhotoUrl(photoUrl, storedPhotoUrl)
                && validContact(workContact, storedWorkContact)
                && validSpecialties(specialties)
                && maxLength(qualifications, QUALIFICATIONS_MAX)
                && maxLength(biography, BIOGRAPHY_MAX)
                && maxLength(consultationInformation, CONSULTATION_MAX);
    }

    static boolean validName(String fullName) {
        if (fullName == null) return false;
        return PersonNameFormat.isValid(fullName.trim().replaceAll("\\s+", " "));
    }

    /** Optional. A Vietnamese mobile number or an email, at most 100 characters; unchanged stored value passes. */
    static boolean validContact(String contact, String stored) {
        String text = clean(contact);
        if (text.isEmpty() || text.equals(clean(stored))) return true;
        return text.length() <= CONTACT_MAX && (PhoneFormat.isValidMobile(text) || EmailFormat.isValid(text));
    }

    /** Optional. An absolute http/https URL with a dotted host and no whitespace; unchanged stored value passes. */
    static boolean validPhotoUrl(String photoUrl, String stored) {
        String text = clean(photoUrl);
        if (text.isEmpty() || text.equals(clean(stored))) return true;
        if (text.length() > PHOTO_URL_MAX || text.chars().anyMatch(Character::isWhitespace)) return false;
        try {
            URI uri = new URI(text);
            String scheme = uri.getScheme();
            String host = uri.getHost();
            return scheme != null && (scheme.equalsIgnoreCase("http") || scheme.equalsIgnoreCase("https"))
                    && host != null && host.contains(".") && !host.startsWith(".") && !host.endsWith(".");
        } catch (URISyntaxException exception) {
            return false;
        }
    }

    /** Optional free text: comma separated items, each a short label. */
    static boolean validSpecialties(String specialties) {
        String text = clean(specialties);
        if (text.length() > SPECIALTIES_MAX) return false;
        for (String item : text.split(",")) {
            String name = item.trim();
            if (name.isEmpty()) continue;
            if (name.length() > SPECIALTY_ITEM_MAX || !SPECIALTY_ITEM.matcher(name).matches()) return false;
        }
        return true;
    }

    /** Length limit; U+0000 is refused because PostgreSQL cannot store it in a text column. */
    private static boolean maxLength(String text, int max) {
        return clean(text).length() <= max && !TextSafety.hasNul(text);
    }

    private static String clean(String text) {
        return text == null ? "" : text.trim();
    }
}
