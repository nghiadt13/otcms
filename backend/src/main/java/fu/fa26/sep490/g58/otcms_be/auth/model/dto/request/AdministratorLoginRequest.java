package fu.fa26.sep490.g58.otcms_be.auth.model.dto.request;

import fu.fa26.sep490.g58.otcms_be.common.api.StrictRequestBody;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class AdministratorLoginRequest extends StrictRequestBody {
    // Anti-abuse ceilings only: the credential check itself decides what is a valid username or password.
    @NotBlank @Size(max = 512)
    private String username;
    @NotBlank @Size(max = 1000)
    private String password;
    /** Không gửi thì coi như ghi nhớ. */
    private Boolean rememberMe;

    public boolean rememberMeOrDefault() {
        return rememberMe == null || rememberMe;
    }
}
