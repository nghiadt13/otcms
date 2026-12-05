package fu.fa26.sep490.g58.otcms_be.auth.service.impl;
import fu.fa26.sep490.g58.otcms_be.auth.service.PatientProfileDirectory;

import fu.fa26.sep490.g58.otcms_be.auth.model.entity.enums.EmailOwnerType;
import fu.fa26.sep490.g58.otcms_be.auth.model.entity.enums.Gender;
import fu.fa26.sep490.g58.otcms_be.auth.model.entity.PatientProfileJpaEntity;
import fu.fa26.sep490.g58.otcms_be.auth.model.entity.enums.PhoneOwnerType;
import fu.fa26.sep490.g58.otcms_be.auth.model.entity.enums.IdentityDocumentType;
import java.util.List;
import java.util.Locale;
import java.time.LocalDate;
import org.springframework.data.domain.PageRequest;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import fu.fa26.sep490.g58.otcms_be.auth.repository.PatientProfileRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import java.util.Optional;
import java.util.UUID;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PatientProfileDirectoryServiceImpl implements PatientProfileDirectory {
    @Override
    @Transactional(readOnly = true)
    public List<ProfileRecord> findProfiles(java.util.Collection<UUID> profileIds) {
        return profiles.findAllById(profileIds).stream().map(this::toRecord).toList();
    }
    private final PatientProfileRepository profiles;

    public PatientProfileDirectoryServiceImpl(PatientProfileRepository profiles) {
        this.profiles = profiles;
    }

    @Override
    @Transactional(readOnly = true)
    public Page<ProfileRecord> search(String fullName, String canonicalPhone, Pageable pageable) {
        if (fullName.matches("(?i)BN-[0-9]+")) {
            return profiles.findByPatientCode(fullName.toUpperCase(Locale.ROOT), pageable).map(this::toRecord);
        }
        // Route each query to its indexed column instead of combining name and phone with OR.
        var matches = canonicalPhone == null
                ? profiles.findByFullNameContainingIgnoreCase(fullName, pageable)
                : profiles.findByPhoneCanonicalStartingWith(canonicalPhone, pageable);
        return matches.map(this::toRecord);
    }

    @Override
    @Transactional
    public ProfileRecord create(ProfileRecord record, String phoneOwnerType) {
        PatientProfileJpaEntity entity = new PatientProfileJpaEntity();
        // PatientProfileJpaEntity uses @GeneratedValue(UUID); leave its id unset so
        // Spring Data persists this as a new row instead of merging a generated id.
        entity.setAccountId(record.accountId());
        entity.setFullName(record.fullName());
        entity.setPhoneCanonical(record.phoneCanonical());
        entity.setPhoneOwnerType(phoneOwnerType == null ? null : PhoneOwnerType.valueOf(phoneOwnerType));
        entity.setDateOfBirth(record.dateOfBirth());
        entity.setGender(Gender.valueOf(record.gender()));
        entity.setAddress(record.address());
        entity.setNationalId(record.nationalId());
        entity.setIdentityDocumentType(record.identityDocumentType() == null ? null
                : IdentityDocumentType.valueOf(record.identityDocumentType()));
        entity.setEmail(record.email());
        entity.setEmailOwnerType(record.emailOwnerType() == null ? null
                : EmailOwnerType.valueOf(record.emailOwnerType()));
        PatientProfileJpaEntity saved = profiles.saveAndFlush(entity);
        String patientCode = profiles.findPatientCodeById(saved.getId()).orElseThrow();
        return toRecord(saved, patientCode);
    }

    @Override
    public Optional<UUID> findProfileAccount(UUID profileId) {
        return profiles.findByIdAndAccountIdIsNotNull(profileId).map(PatientProfileJpaEntity::getAccountId);
    }
    @Override
    public Optional<UUID> findPatientProfile(UUID accountId) {
        return profiles.findByAccountId(accountId).map(PatientProfileJpaEntity::getId);
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<ProfileRecord> findProfile(UUID profileId) {
        return profiles.findById(profileId).map(this::toRecord);
    }

    private ProfileRecord toRecord(PatientProfileJpaEntity entity) {
        return toRecord(entity, entity.getPatientCode());
    }

    private ProfileRecord toRecord(PatientProfileJpaEntity entity, String patientCode) {
        return new ProfileRecord(entity.getId(), entity.getAccountId(), entity.getFullName(), entity.getPhoneCanonical(),
                entity.getPhoneOwnerType() == null ? null : entity.getPhoneOwnerType().name(), entity.getDateOfBirth(), entity.getGender().name(),
                entity.getAddress(), entity.getNationalId(),
                entity.getIdentityDocumentType() == null ? null : entity.getIdentityDocumentType().name(),
                entity.getEmail(),
                entity.getEmailOwnerType() == null ? null : entity.getEmailOwnerType().name(),
                entity.getVersion(), patientCode);
    }

    @Override
    @Transactional(readOnly = true)
    public List<ProfileRecord> match(String phone, LocalDate dob, String normalizedFullName) {
        var limit = PageRequest.of(0, 2);
        var result = normalizedFullName == null
                ? profiles.findByPhoneCanonicalAndDateOfBirth(phone, dob, limit)
                : profiles.findExactMatches(phone, dob, normalizedFullName, limit);
        return result.stream().map(this::toRecord).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<ProfileRecord> matchDependent(String normalizedName, LocalDate dob, String nationalId) {
        return profiles.findDependentMatches(normalizedName, dob, nationalId, PageRequest.of(0, 2))
                .stream().map(this::toRecord).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public boolean duplicateExists(String phone, LocalDate dob, String normalizedFullName) {
        return !profiles.findExactMatches(phone, dob, normalizedFullName, PageRequest.of(0, 1)).isEmpty();
    }

    @Override
    @Transactional(readOnly = true)
    public boolean nationalIdTaken(String nationalId, UUID exceptProfileId) {
        if (nationalId == null || nationalId.isBlank()) {
            return false;
        }
        String trimmed = nationalId.trim();
        long count = exceptProfileId == null
                ? profiles.countByNationalId(trimmed)
                : profiles.countByNationalIdExcept(trimmed, exceptProfileId);
        return count > 0;
    }

    @Override
    @Transactional
    public ProfileRecord update(ProfileRecord record, long expectedVersion) {
        var entity = profiles.findById(record.id()).orElseThrow(() ->
                new IllegalStateException("Patient profile disappeared during managed update"));
        if (entity.getVersion() != expectedVersion)
            throw new ObjectOptimisticLockingFailureException(PatientProfileJpaEntity.class, record.id());
        entity.setFullName(record.fullName());
        entity.setPhoneCanonical(record.phoneCanonical());
        entity.setPhoneOwnerType(record.phoneOwnerType() == null ? null : PhoneOwnerType.valueOf(record.phoneOwnerType()));
        entity.setDateOfBirth(record.dateOfBirth());
        entity.setGender(Gender.valueOf(record.gender()));
        entity.setAddress(record.address());
        entity.setNationalId(record.nationalId());
        entity.setIdentityDocumentType(record.identityDocumentType() == null ? null
                : IdentityDocumentType.valueOf(record.identityDocumentType()));
        // UC-11 / BR-15: email and email owner can only be changed while the profile is unlinked.
        if (entity.getAccountId() == null) {
            entity.setEmail(record.email());
            entity.setEmailOwnerType(record.emailOwnerType() == null ? null
                    : EmailOwnerType.valueOf(record.emailOwnerType()));
        }
        // Keep account linkage and the managed version untouched. Hibernate guards the UPDATE with its version.
        profiles.flush();
        return toRecord(entity);
    }

    @Override
    @Transactional
    public Optional<UUID> autoLinkUnlinkedOwnProfile(UUID accountId, String normalizedEmail) {
        if (accountId == null || normalizedEmail == null || normalizedEmail.isBlank()) {
            return Optional.empty();
        }
        if (profiles.findByAccountId(accountId).isPresent()) {
            return Optional.empty();
        }
        String email = normalizedEmail.trim().toLowerCase(Locale.ROOT);
        var candidates = profiles.findUnlinkedByEmailAndOwnerForUpdate(
                email, EmailOwnerType.PATIENT, PageRequest.of(0, 2));
        if (candidates.size() != 1) {
            return Optional.empty();
        }
        var profile = candidates.getFirst();
        profile.setAccountId(accountId);
        profiles.saveAndFlush(profile);
        return Optional.of(profile.getId());
    }
}
