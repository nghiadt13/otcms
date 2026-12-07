package fu.fa26.sep490.g58.otcms_be.staff.service;

import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.response.OwnStaffProfileResponse;
import java.util.Optional;

public interface OwnStaffProfileService {
    Optional<OwnStaffProfileResponse> find(AuthenticatedAccount actor);
}
