package fu.fa26.sep490.g58.otcms_be.staff.model.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Account and directory flags cannot be changed through a profile edit. The free-text fields only carry an
 * anti-abuse ceiling here; their real limits (specialties 500, qualifications 200, biography 2000, consultation 1000)
 * are enforced by DoctorProfileInputRules, which answers MSG-22.
 */
public record DoctorProfileEditRequest(@NotBlank @Size(max = 160) String fullName,
        @Size(max = 2048) String photoUrl, @Size(max = 254) String workContact,
        @Size(max = 20000) String specialties, @Size(max = 20000) String qualifications,
        @Size(max = 20000) String biography, @Size(max = 20000) String consultationInformation) { }
