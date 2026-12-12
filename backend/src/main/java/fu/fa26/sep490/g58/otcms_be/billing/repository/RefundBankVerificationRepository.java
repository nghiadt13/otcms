package fu.fa26.sep490.g58.otcms_be.billing.repository;

import fu.fa26.sep490.g58.otcms_be.auth.model.entity.VerificationCodeJpaEntity;
import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/**
 * REFUND_BANK rows of verification_codes. Each business flow owns its own OTP challenge rows (see
 * {@code EmailOtpService}); the same table is used by the dependent-add flow in the patient feature.
 */
public interface RefundBankVerificationRepository extends JpaRepository<VerificationCodeJpaEntity, UUID> {
    String PURPOSE = "fu.fa26.sep490.g58.otcms_be.auth.model.entity.enums.VerificationPurpose.REFUND_BANK";

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from VerificationCodeJpaEntity r where r.purpose = " + PURPOSE
            + " and r.accountId = :account and r.consumedAt is null and r.supersededAt is null")
    Optional<VerificationCodeJpaEntity> findCurrentForUpdate(@Param("account") UUID account);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from VerificationCodeJpaEntity r where r.purpose = " + PURPOSE + " and r.id = :id")
    Optional<VerificationCodeJpaEntity> findByIdForUpdate(@Param("id") UUID id);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update VerificationCodeJpaEntity r set r.supersededAt = :now where r.purpose = " + PURPOSE
            + " and r.accountId = :account and r.consumedAt is null and r.supersededAt is null")
    int supersedeOpen(@Param("account") UUID account, @Param("now") Instant now);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update VerificationCodeJpaEntity r set r.codeHash = :hash where r.purpose = " + PURPOSE
            + " and r.id = :id and r.consumedAt is null and r.supersededAt is null and r.expiresAt > :now")
    int activateIfCurrent(@Param("id") UUID id, @Param("hash") String hash, @Param("now") Instant now);

    @Query("select count(r) from VerificationCodeJpaEntity r where r.purpose = " + PURPOSE
            + " and r.accountId = :account and r.createdAt > :since")
    long countSince(@Param("account") UUID account, @Param("since") Instant since);
}
