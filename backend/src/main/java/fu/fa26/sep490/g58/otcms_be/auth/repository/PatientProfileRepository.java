package fu.fa26.sep490.g58.otcms_be.auth.repository;

import fu.fa26.sep490.g58.otcms_be.auth.model.entity.PatientProfileJpaEntity;
import fu.fa26.sep490.g58.otcms_be.auth.model.entity.enums.EmailOwnerType;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import java.util.UUID;
import java.util.Optional;
import java.util.List;
import java.time.LocalDate;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PatientProfileRepository extends JpaRepository<PatientProfileJpaEntity, UUID> {
    @Query("select profile.patientCode from PatientProfileJpaEntity profile where profile.id = :id")
    Optional<String> findPatientCodeById(@Param("id") UUID id);

    List<PatientProfileJpaEntity> findByPhoneCanonicalAndDateOfBirth(String phoneCanonical, LocalDate dateOfBirth,
            Pageable pageable);

    // Normalize legacy stored names too; parameters are bound, never interpolated.
    @Query(value = """
            SELECT * FROM patient_profiles
            WHERE phone_canonical = :phone AND date_of_birth = :dob
              AND lower(normalize(btrim(regexp_replace(full_name, '\\s+', ' ', 'g')), NFC))
                  = lower(normalize(:fullName, NFC))
            """, nativeQuery = true)
    List<PatientProfileJpaEntity> findExactMatches(@Param("phone") String phone, @Param("dob") LocalDate dob,
            @Param("fullName") String fullName, Pageable pageable);

    @Query(value = """
            SELECT * FROM patient_profiles
            WHERE date_of_birth = :dob
              AND national_id IS NOT DISTINCT FROM :nationalId
              AND lower(normalize(btrim(regexp_replace(full_name, '\\s+', ' ', 'g')), NFC))
                  = lower(normalize(:fullName, NFC))
            """, nativeQuery = true)
    List<PatientProfileJpaEntity> findDependentMatches(@Param("fullName") String fullName,
            @Param("dob") LocalDate dob, @Param("nationalId") String nationalId, Pageable pageable);

    Page<PatientProfileJpaEntity> findByFullNameContainingIgnoreCase(String fullName, Pageable pageable);
    Page<PatientProfileJpaEntity> findByPatientCode(String patientCode, Pageable pageable);
    Page<PatientProfileJpaEntity> findByPhoneCanonicalStartingWith(String phonePrefix, Pageable pageable);
    Optional<PatientProfileJpaEntity> findByIdAndAccountIdIsNotNull(UUID id);
    Optional<PatientProfileJpaEntity> findByAccountId(UUID accountId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from PatientProfileJpaEntity p where p.accountId is null and p.email = :email and p.emailOwnerType = :ownerType")
    List<PatientProfileJpaEntity> findUnlinkedByEmailAndOwnerForUpdate(
            @Param("email") String email,
            @Param("ownerType") EmailOwnerType ownerType,
            Pageable pageable);

    @Query("select count(p) from PatientProfileJpaEntity p where trim(p.nationalId) = :nationalId")
    long countByNationalId(@Param("nationalId") String nationalId);

    @Query("select count(p) from PatientProfileJpaEntity p where trim(p.nationalId) = :nationalId and p.id <> :profileId")
    long countByNationalIdExcept(@Param("nationalId") String nationalId, @Param("profileId") UUID profileId);
}
