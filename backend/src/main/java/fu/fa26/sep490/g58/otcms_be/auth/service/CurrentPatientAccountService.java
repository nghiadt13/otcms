package fu.fa26.sep490.g58.otcms_be.auth.service;

import fu.fa26.sep490.g58.otcms_be.auth.exception.CurrentPatientAccountException;
import fu.fa26.sep490.g58.otcms_be.auth.model.entity.AccountJpaEntity;
import fu.fa26.sep490.g58.otcms_be.auth.model.entity.enums.AccountType;
import fu.fa26.sep490.g58.otcms_be.auth.repository.AccountRepository;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.common.validation.PersonNameFormat;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Service
public class CurrentPatientAccountService {
    private final AccountRepository accounts;
    private final PatientProfileDirectory patientProfiles;

    public CurrentPatientAccountService(AccountRepository accounts, PatientProfileDirectory patientProfiles) {
        this.accounts = accounts;
        this.patientProfiles = patientProfiles;
    }

    @Transactional(readOnly = true)
    public CurrentPatientAccount get(AuthenticatedAccount actor) {
        AccountJpaEntity account = patientAccount(actor);
        String displayName = account.getDisplayName();
        if (displayName == null || displayName.isBlank()) {
            displayName = patientProfiles.findPatientProfile(account.getId())
                    .flatMap(patientProfiles::findProfile)
                    .map(PatientProfileDirectory.ProfileRecord::fullName)
                    .orElse(null);
        }
        // Account just registered (no SELF profile yet): fall back to the name typed at sign-up.
        if (displayName == null || displayName.isBlank()) {
            String fullName = account.getFullName();
            displayName = fullName == null || fullName.isBlank() ? null : fullName;
        }
        return toResponse(account, displayName);
    }

    @Transactional
    public CurrentPatientAccount updateDisplayName(AuthenticatedAccount actor, String requestedName) {
        // Same name rule as registration: letters, spaces and . ' - only (no digits or symbols).
        String displayName = requestedName == null ? "" : requestedName.trim().replaceAll("\\s+", " ");
        if (!PersonNameFormat.isValid(displayName)) throw new CurrentPatientAccountException("VALIDATION_FAILED");

        AccountJpaEntity account = patientAccount(actor);
        account.setDisplayName(displayName);
        accounts.save(account);
        return toResponse(account, displayName);
    }

    private AccountJpaEntity patientAccount(AuthenticatedAccount actor) {
        if (actor == null || actor.accountId() == null) {
            throw new CurrentPatientAccountException("FORBIDDEN");
        }
        AccountJpaEntity account = accounts.findById(actor.accountId())
                .orElseThrow(() -> new CurrentPatientAccountException("ACCOUNT_NOT_FOUND"));
        if (account.getAccountType() != AccountType.PATIENT) {
            throw new CurrentPatientAccountException("FORBIDDEN");
        }
        return account;
    }

    private CurrentPatientAccount toResponse(AccountJpaEntity account, String displayName) {
        return new CurrentPatientAccount(account.getId(), displayName, account.getNormalizedEmail(),
                account.getStatus().name());
    }

    public record CurrentPatientAccount(UUID id, String displayName, String email, String status) { }
}
