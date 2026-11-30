package fu.fa26.sep490.g58.otcms_be.staff.service;

import fu.fa26.sep490.g58.otcms_be.auth.service.StaffAccountDirectory;
import fu.fa26.sep490.g58.otcms_be.auth.validation.TextSafety;
import fu.fa26.sep490.g58.otcms_be.appointment.service.AppointmentMutationImpactService;
import fu.fa26.sep490.g58.otcms_be.common.storage.ObjectStoragePort;
import fu.fa26.sep490.g58.otcms_be.common.validation.EmailFormat;
import fu.fa26.sep490.g58.otcms_be.common.validation.PersonNameFormat;
import fu.fa26.sep490.g58.otcms_be.common.validation.PhoneFormat;
import fu.fa26.sep490.g58.otcms_be.staff.exception.StaffProfileException;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.request.StaffProfileInput;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.response.StaffProfileResponse;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.response.StaffProfileResponse.DoctorInfo;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.response.StaffProfilesPageResponse;
import fu.fa26.sep490.g58.otcms_be.staff.model.entity.StaffProfileJpaEntity;
import fu.fa26.sep490.g58.otcms_be.staff.repository.DoctorWorkShiftRepository;
import fu.fa26.sep490.g58.otcms_be.staff.repository.StaffProfileRepository;
import fu.fa26.sep490.g58.otcms_be.visit.service.VisitMutationImpactService;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.time.Instant;
import javax.imageio.ImageIO;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Service
public class StaffProfileAdminService {
    private static final Logger log = LoggerFactory.getLogger(StaffProfileAdminService.class);
    private final StaffProfileRepository profiles;
    private final StaffAccountDirectory accounts;
    private final AppointmentMutationImpactService appointments;
    private final ObjectStoragePort storage;
    private final VisitMutationImpactService visits;
    private final DoctorWorkShiftRepository shifts;

    @Autowired
    public StaffProfileAdminService(StaffProfileRepository profiles,
            StaffAccountDirectory accounts, AppointmentMutationImpactService appointments,
            ObjectStoragePort storage, VisitMutationImpactService visits,
            DoctorWorkShiftRepository shifts) {
        this.profiles = profiles; this.accounts = accounts;
        this.appointments = appointments; this.storage = storage;
        this.visits = visits; this.shifts = shifts;
    }

    public StaffProfileAdminService(StaffProfileRepository profiles,
            StaffAccountDirectory accounts, AppointmentMutationImpactService appointments,
            ObjectStoragePort storage, VisitMutationImpactService visits) {
        this(profiles, accounts, appointments, storage, visits, null);
    }

    public StaffProfileAdminService(StaffProfileRepository profiles,
            StaffAccountDirectory accounts, AppointmentMutationImpactService appointments,
            ObjectStoragePort storage) {
        this(profiles, accounts, appointments, storage, null, null);
    }

    @Transactional(readOnly = true)
    public StaffProfilesPageResponse list(String q, String role, String status, Boolean isPublic, int page, int size) {
        if (page < 0 || size < 1 || size > 100) throw invalid();
        String term = q == null ? "" : q.trim().toLowerCase(Locale.ROOT);
        if (term.length() > 100
                || (status != null && !status.isBlank() && !List.of("ACTIVE", "REMOVED").contains(status))) {
            throw invalid();
        }
        List<StaffProfileResponse> matched = profiles.findAll().stream().map(this::response)
                .filter(p -> term.isEmpty() || p.displayName().toLowerCase(Locale.ROOT).contains(term)
                        || p.username().toLowerCase(Locale.ROOT).contains(term))
                .filter(p -> role == null || role.isBlank() || p.role().equals(role))
                .filter(p -> status == null || status.isBlank() || p.status().equals(status))
                .filter(p -> isPublic == null || (p.isPublic() != null && p.isPublic().equals(isPublic)))
                .sorted(Comparator.comparing(StaffProfileResponse::displayName, String.CASE_INSENSITIVE_ORDER))
                .toList();
        int start = (int) Math.min((long) page * size, matched.size());
        int end = Math.min(start + size, matched.size());
        return new StaffProfilesPageResponse(matched.subList(start, end), page, size,
                matched.size(), (matched.size() + size - 1) / size);
    }

    @Transactional(readOnly = true)
    public StaffProfileResponse detail(UUID id) { return response(find(id)); }

    @Transactional(readOnly = true)
    public List<StaffAccountDirectory.Entry> eligible() {
        return accounts.activeStaff().stream().filter(a -> !profiles.existsByAccountId(a.id())).toList();
    }

    @Transactional
    public StaffProfileResponse create(StaffProfileInput input, byte[] photo, String photoType) {
        if (input == null || input.accountId() == null) throw invalid();
        var account = accounts.activeStaff(input.accountId()).orElseThrow(() ->
                new StaffProfileException("STAFF_ACCOUNT_UNAVAILABLE"));
        if (profiles.existsByAccountId(account.id())) throw new StaffProfileException("STAFF_PROFILE_CONFLICT");
        validate(input, account.role().name(), null);
        UUID id = UUID.randomUUID();
        StaffProfileJpaEntity profile = new StaffProfileJpaEntity(id, account.id(),
                input.displayName().trim().replaceAll("\\s+", " "), input.workContact().trim());
        validatePhoto(photo, photoType);
        // Object first; the row points at it in the same transaction and the object goes away if that fails.
        String newKey = photo == null ? null : uploadPhoto(id, photo, photoType);
        try {
            if (newKey != null) profile.photo(newKey, photoType);
            if (account.role().name().equals("DOCTOR")) {
                DoctorInfo info = input.doctor();
                profile.becomeDoctor(String.join(",", info.specialties()), info.qualifications(),
                        info.biography(), info.consultationInfo(), info.isPublic());
                if (profile.photoStorageKey() != null) profile.updatePhotoUrl(photoPath(id));
            }
            profiles.saveAndFlush(profile);
            return response(profile);
        } catch (RuntimeException exception) {
            deleteQuietly(newKey);
            throw exception;
        }
    }

    @Transactional
    public StaffProfileResponse update(UUID id, StaffProfileInput input, byte[] photo, String photoType) {
        StaffProfileJpaEntity profile = findActive(id);
        var account = accounts.staff(profile.accountId()).orElseThrow(() ->
                new StaffProfileException("STAFF_ACCOUNT_UNAVAILABLE"));
        validate(input, account.role().name(), profile.workContact());
        profile.update(input.displayName().trim().replaceAll("\\s+", " "), input.workContact().trim());
        validatePhoto(photo, photoType);
        String previousKey = profile.photoStorageKey();
        String newKey = photo == null ? null : uploadPhoto(id, photo, photoType);
        try {
            if (newKey != null) profile.photo(newKey, photoType);
            if (account.role().name().equals("DOCTOR")) {
                if (!profile.isDoctor()) throw new StaffProfileException("STAFF_PROFILE_NOT_FOUND");
                DoctorInfo info = input.doctor();
                profile.updateDoctorProfile(profile.displayName(), profile.workContact(),
                        String.join(",", info.specialties()), info.qualifications(), info.biography(),
                        info.consultationInfo(), info.isPublic());
                if (profile.photoStorageKey() != null) profile.updatePhotoUrl(photoPath(id));
            }
            profiles.saveAndFlush(profile);
            if (newKey != null) deleteAfterCommit(previousKey);
            return response(profile);
        } catch (RuntimeException exception) {
            deleteQuietly(newKey);
            throw exception;
        }
    }

    @Transactional
    public void remove(UUID id) {
        StaffProfileJpaEntity profile = findActive(id);
        Instant now = Instant.now();
        if (profile.isDoctor()) {
            boolean hasFutureAppointments = appointments.findProtectedBookingIntervals(id).stream()
                    .anyMatch(interval -> interval.occupiedUntil().isAfter(now));
            boolean hasActiveCare = visits != null && !visits.findActiveCareIntervals(id).isEmpty();
            if (hasFutureAppointments || hasActiveCare)
                throw new StaffProfileException("DOCTOR_HAS_FUTURE_APPOINTMENTS");
        }
        if (shifts != null && shifts.existsByDoctorProfileIdAndEndsAtAfter(id, now)) {
            throw new StaffProfileException("STAFF_SHIFT_CONFLICT");
        }
        if (profile.isDoctor()) {
            profile.updateDirectoryState(false, false, false);
        }
        profile.remove();
        profiles.save(profile);
    }

    @Transactional
    public StaffProfileResponse savePhoto(UUID id, byte[] bytes, String type) {
        StaffProfileJpaEntity profile = findActive(id);
        if (bytes == null) throw invalid();
        validatePhoto(bytes, type);
        String previousKey = profile.photoStorageKey();
        String newKey = uploadPhoto(id, bytes, type);
        try {
            if (newKey != null) profile.photo(newKey, type);
            if (profile.isDoctor()) profile.updatePhotoUrl(photoPath(id));
            profiles.saveAndFlush(profile);
            if (newKey != null) deleteAfterCommit(previousKey);
            return response(profile);
        } catch (RuntimeException exception) {
            deleteQuietly(newKey);
            throw exception;
        }
    }

    private void validatePhoto(byte[] bytes, String type) {
        if (bytes == null) return;
        if (bytes.length == 0 || bytes.length > 2 * 1024 * 1024 || type == null
                || !List.of("image/jpeg", "image/png", "image/webp").contains(type)) throw invalid();
        boolean signature = switch (type) {
            case "image/jpeg" -> bytes.length >= 3 && (bytes[0] & 255) == 0xFF
                    && (bytes[1] & 255) == 0xD8 && (bytes[2] & 255) == 0xFF
                    && isDecodableImage(bytes);
            case "image/png" -> bytes.length >= 8 && (bytes[0] & 255) == 0x89
                    && bytes[1] == 'P' && bytes[2] == 'N' && bytes[3] == 'G'
                    && bytes[4] == 0x0D && bytes[5] == 0x0A && bytes[6] == 0x1A && bytes[7] == 0x0A
                    && (bytes.length == 8 || isDecodableImage(bytes));
            case "image/webp" -> bytes.length >= 12 && bytes[0] == 'R' && bytes[1] == 'I'
                    && bytes[2] == 'F' && bytes[3] == 'F' && bytes[8] == 'W'
                    && bytes[9] == 'E' && bytes[10] == 'B' && bytes[11] == 'P';
            default -> false;
        };
        if (!signature) throw invalid();
    }

    private static boolean isDecodableImage(byte[] bytes) {
        try {
            BufferedImage image = ImageIO.read(new ByteArrayInputStream(bytes));
            return image != null && image.getWidth() > 0 && image.getHeight() > 0;
        } catch (IOException | RuntimeException ex) {
            return false;
        }
    }

    /** Writes the photo under a fresh key; the caller stores that key on the row afterwards. */
    private String uploadPhoto(UUID staffProfileId, byte[] bytes, String type) {
        String key = "staff-photos/" + staffProfileId + "/" + UUID.randomUUID() + "." + extension(type);
        storage.put(key, type, bytes);
        return key;
    }

    private String extension(String type) {
        return switch (type) {
            case "image/jpeg" -> "jpg";
            case "image/png" -> "png";
            case "image/webp" -> "webp";
            default -> throw invalid();
        };
    }

    /** Best effort: an orphan object only wastes space, so a failed delete is logged, not thrown. */
    private void deleteQuietly(String key) {
        if (key == null) return;
        try {
            storage.delete(key);
        } catch (RuntimeException exception) {
            log.warn("Could not delete staff photo object {}", key, exception);
        }
    }

    /** Removes a replaced photo object once the new row is saved: after commit in a transaction, at once otherwise. */
    private void deleteAfterCommit(String key) {
        if (key == null) return;
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            deleteQuietly(key);
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCommit() { deleteQuietly(key); }
        });
    }

    /** Photo bytes read from object storage, with the content type kept on the profile row. */
    public record StaffPhoto(byte[] content, String contentType) { }

    /** Photo of an ACTIVE profile the caller may see; a missing key or missing object means no photo. */
    @Transactional(readOnly = true)
    public StaffPhoto photo(UUID id, boolean admin) {
        StaffProfileJpaEntity profile = find(id);
        if (!"ACTIVE".equals(profile.status()) || profile.photoStorageKey() == null)
            throw new StaffProfileException("STAFF_PROFILE_NOT_FOUND");
        // A private photo looks exactly like a missing one, so outsiders cannot probe which profiles exist.
        if (!admin && !(profile.isDoctor() && profile.publiclyVisible() && profile.inActiveDirectory()))
            throw new StaffProfileException("STAFF_PROFILE_NOT_FOUND");
        byte[] content = storage.get(profile.photoStorageKey()).orElseThrow(() ->
                new StaffProfileException("STAFF_PROFILE_NOT_FOUND"));
        return new StaffPhoto(content, profile.photoContentType());
    }

    private StaffProfileJpaEntity find(UUID id) {
        if (id == null) throw new StaffProfileException("STAFF_PROFILE_NOT_FOUND");
        return profiles.findById(id).orElseThrow(() -> new StaffProfileException("STAFF_PROFILE_NOT_FOUND"));
    }
    private StaffProfileJpaEntity findActive(UUID id) {
        StaffProfileJpaEntity profile = find(id);
        if (!"ACTIVE".equals(profile.status())) throw new StaffProfileException("STAFF_PROFILE_CONFLICT");
        return profile;
    }
    /** {@code storedContact}: contact already on the profile (edit); an unchanged value is not re-checked. */
    private void validate(StaffProfileInput input, String role, String storedContact) {
        if (input == null || input.displayName() == null
                || !PersonNameFormat.isValid(input.displayName().trim().replaceAll("\\s+", " "))
                || input.workContact() == null
                || input.workContact().isBlank() || input.workContact().trim().length() > 100
                || !validContact(input.workContact().trim(), storedContact)
                || (role.equals("DOCTOR") && input.doctor() == null)
                || (!role.equals("DOCTOR") && input.doctor() != null)) throw invalid();
        if (role.equals("DOCTOR")) {
            DoctorInfo doctor = input.doctor();
            // The list is joined into one text of at most 500 characters (same limit as the doctor-profile form).
            if (doctor.specialties() == null || doctor.specialties().size() > 50
                    || doctor.specialties().stream().anyMatch(s -> s == null || s.contains(",") || s.length() > 100)
                    || String.join(",", doctor.specialties()).length() > 500
                    || doctor.qualifications() == null || doctor.qualifications().length() > 200
                    || doctor.biography() == null || doctor.biography().length() > 2000
                    || doctor.consultationInfo() == null || doctor.consultationInfo().length() > 1000
                    // U+0000 cannot be stored in a PostgreSQL text column.
                    || TextSafety.hasNul(doctor.qualifications()) || TextSafety.hasNul(doctor.biography())
                    || TextSafety.hasNul(doctor.consultationInfo())
                    || doctor.specialties().stream().anyMatch(TextSafety::hasNul))
                throw invalid();
        }
    }
    /** Vietnamese mobile number or email (shared formats); the value already stored is accepted as is. */
    private static boolean validContact(String contact, String stored) {
        if (stored != null && contact.equals(stored.trim())) return true;
        return PhoneFormat.isValidMobile(contact) || EmailFormat.isValid(contact);
    }
    private StaffProfileException invalid() { return new StaffProfileException("VALIDATION_FAILED"); }
    private String photoPath(UUID id) { return "/api/v1/staff-profiles/" + id + "/photo"; }
    private StaffProfileResponse response(StaffProfileJpaEntity profile) {
        var account = accounts.staff(profile.accountId()).orElseThrow(() ->
                new StaffProfileException("STAFF_ACCOUNT_UNAVAILABLE"));
        // Doctor fields live on the same row since final-db V110; non-doctors keep null doctor fields.
        StaffProfileJpaEntity doctor = profile.isDoctor() ? profile : null;
        DoctorInfo info = doctor == null ? null : new DoctorInfo(
                doctor.specialties().isBlank() ? List.of() : List.of(doctor.specialties().split(",")),
                doctor.qualifications(), doctor.biography(), doctor.consultationInformation(), doctor.publiclyVisible());
        boolean active = profile.status().equals("ACTIVE");
        String role = account.role().name().equals("DOCTOR") ? "ORTHOPEDIC_DOCTOR" : account.role().name();
        String photoUrl = profile.photoStorageKey() == null
                ? doctor == null ? null : doctor.photoUrl() : photoPath(profile.id());
        return new StaffProfileResponse(profile.id(), profile.accountId(), account.username(), role,
                profile.displayName(), photoUrl, profile.workContact(), profile.status(),
                doctor == null ? null : doctor.publiclyVisible(), active
                    ? doctor == null ? List.of("edit", "remove") : List.of("edit", "remove", "togglePublic")
                    : List.of(), info, active && doctor != null && doctor.publiclyVisible()
                    ? "/doctors/" + profile.id() : null,
                doctor == null ? null : doctor.acceptingNewBookings(),
                doctor == null ? null : doctor.inActiveDirectory());
    }
}
