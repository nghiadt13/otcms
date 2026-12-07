package fu.fa26.sep490.g58.otcms_be.clinical.repository;

import fu.fa26.sep490.g58.otcms_be.clinical.model.entity.ClinicalOrderingRoundJpaEntity;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

/** Ordering rounds. Reception worklists paginate by visit so orders from one visit stay together. */
public interface ClinicalOrderingRoundRepository extends JpaRepository<ClinicalOrderingRoundJpaEntity, UUID> {
    Optional<ClinicalOrderingRoundJpaEntity> findTopByVisitIdOrderByRoundNumberDesc(UUID visitId);
    List<ClinicalOrderingRoundJpaEntity> findByVisitIdOrderByRoundNumberAsc(UUID visitId);
    List<ClinicalOrderingRoundJpaEntity> findByVisitIdIn(Collection<UUID> visitIds);
    @org.springframework.data.jpa.repository.Query(value = """
            select visit_id
              from service_order_rounds
             group by visit_id
             order by max(ordered_at) desc, visit_id
            """, countQuery = "select count(distinct visit_id) from service_order_rounds", nativeQuery = true)
    Page<UUID> findReceptionVisitIds(Pageable pageable);

    @org.springframework.data.jpa.repository.Query(value = "select distinct visit_id from service_order_rounds", nativeQuery = true)
    List<UUID> findAllReceptionVisitIds();
}
