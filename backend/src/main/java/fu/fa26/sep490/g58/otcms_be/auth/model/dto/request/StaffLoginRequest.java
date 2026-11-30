package fu.fa26.sep490.g58.otcms_be.auth.model.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Size;

/** Accepts username for current staff accounts and email for older accounts. */
public class StaffLoginRequest {
    // Anti-abuse ceilings only: the credential check itself decides what is a valid identifier or password.
    @Size(max = 512) private String username;
    @Size(max = 512) private String email;
    @NotBlank @Size(max = 1000) private String password;
    /** Không gửi thì coi như ghi nhớ. */
    private Boolean rememberMe;

    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public String getPassword() { return password; }
    public void setPassword(String password) { this.password = password; }
    public Boolean getRememberMe() { return rememberMe; }
    public void setRememberMe(Boolean rememberMe) { this.rememberMe = rememberMe; }
    public boolean rememberMeOrDefault() { return rememberMe == null || rememberMe; }
    public String identifier() { return username != null && !username.isBlank() ? username : email; }
    @AssertTrue public boolean isIdentifierValid() {
        return (username != null && !username.isBlank()) != (email != null && !email.isBlank());
    }
}
