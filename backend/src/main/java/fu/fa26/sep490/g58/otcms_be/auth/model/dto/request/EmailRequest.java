package fu.fa26.sep490.g58.otcms_be.auth.model.dto.request;

import fu.fa26.sep490.g58.otcms_be.common.validation.EmailFormat;
import jakarta.validation.constraints.*;
public class EmailRequest {
    private @NotBlank @Pattern(regexp = EmailFormat.REGEX) @Size(max = 254) String email;
    public EmailRequest() { }
    public EmailRequest(@NotBlank @Pattern(regexp = EmailFormat.REGEX) @Size(max = 254) String email) {
        this.email = email;
    }
    public String getEmail() { return email; }
    public String email() { return email; }
    public void setEmail(String email) { this.email = email; }
}
