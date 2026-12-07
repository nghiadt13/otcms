package fu.fa26.sep490.g58.otcms_be.staff.service.impl;

import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.response.OwnStaffProfileResponse;
import fu.fa26.sep490.g58.otcms_be.staff.repository.StaffProfileRepository;
import fu.fa26.sep490.g58.otcms_be.staff.service.OwnStaffProfileService;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class OwnStaffProfileServiceImpl implements OwnStaffProfileService {
    private final StaffProfileRepository profiles;

    public OwnStaffProfileServiceImpl(StaffProfileRepository profiles) { this.profiles = profiles; }

    @Override
    @Transactional(readOnly = true)
    public Optional<OwnStaffProfileResponse> find(AuthenticatedAccount actor) {
        return profiles.findByAccountId(actor.accountId())
                .filter(profile -> !"REMOVED".equals(profile.status()))
                .map(profile -> new OwnStaffProfileResponse(profile.displayName(), profile.workContact()));
    }
}
