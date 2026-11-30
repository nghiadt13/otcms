package fu.fa26.sep490.g58.otcms_be.auth.model.dto.request;

import fu.fa26.sep490.g58.otcms_be.common.validation.EmailFormat;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Anti-abuse ceilings only: the OTP and BR-04 password rules are enforced by the service (MSG-77 / MSG-08). */
public record PatientOtpResetRequest(@NotBlank @Pattern(regexp = EmailFormat.REGEX) @Size(max = 254) String email,
                                     @NotBlank @Size(max = 64) String otp,
                                     @NotBlank @Size(max = 1000) String newPassword) {
    @Override public String toString() { return "PatientOtpResetRequest[REDACTED]"; }
}
