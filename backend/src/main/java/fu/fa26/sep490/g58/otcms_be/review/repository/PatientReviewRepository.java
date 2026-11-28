package fu.fa26.sep490.g58.otcms_be.review.repository;

import fu.fa26.sep490.g58.otcms_be.review.model.ReviewStatus;
import fu.fa26.sep490.g58.otcms_be.review.model.entity.PatientReviewJpaEntity;
import java.util.List;
import java.util.Collection;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.*;

public interface PatientReviewRepository extends JpaRepository<PatientReviewJpaEntity, UUID>,
        JpaSpecificationExecutor<PatientReviewJpaEntity> {
    boolean existsByVisitId(UUID visitId);
    List<PatientReviewJpaEntity> findByPatientProfileIdOrderBySubmittedAtDescIdDesc(UUID profileId);
    List<PatientReviewJpaEntity> findByAuthorAccountIdOrderBySubmittedAtDescIdDesc(UUID accountId);
    Page<PatientReviewJpaEntity> findByAuthorAccountIdAndPatientProfileIdIn(UUID accountId,
            Collection<UUID> patientProfileIds, Pageable pageable);
    @Query("select distinct r.visitId from PatientReviewJpaEntity r "
            + "where r.patientProfileId in :profileIds and r.visitId in :visitIds")
    List<UUID> findReviewedVisitIds(Collection<UUID> profileIds, Collection<UUID> visitIds);
    long countByStatus(ReviewStatus status);
    @Query("select coalesce(avg(r.rating), 0.0) from PatientReviewJpaEntity r where r.status = :status")
    double averageRating(ReviewStatus status);
}
