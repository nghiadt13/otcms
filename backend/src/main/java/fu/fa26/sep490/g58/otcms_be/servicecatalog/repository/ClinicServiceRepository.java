package fu.fa26.sep490.g58.otcms_be.servicecatalog.repository;

import fu.fa26.sep490.g58.otcms_be.servicecatalog.model.entity.ClinicServiceJpaEntity;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.model.ClinicServiceType;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ClinicServiceRepository extends JpaRepository<ClinicServiceJpaEntity, UUID> {
    @Query("""
            select service from ClinicServiceJpaEntity service
            where (:query = '' or lower(service.name) like lower(concat('%', :query, '%')))
              and (:active is null or service.active = :active)
              and (:type is null or service.type = :type)
            """)
    Page<ClinicServiceJpaEntity> searchAdminCatalog(@Param("query") String query,
            @Param("active") Boolean active, @Param("type") ClinicServiceType type, Pageable pageable);
    interface ImagingQueueServiceRow {
        java.util.UUID getId();
        fu.fa26.sep490.g58.otcms_be.servicecatalog.model.ClinicServiceType getType();
        String getModality();
        boolean getActive();
    }
    @org.springframework.data.jpa.repository.Query("""
            select s.id as id, s.type as type, s.modality as modality, s.active as active
            from ClinicServiceJpaEntity s where s.id in :ids
            """)
    java.util.List<ImagingQueueServiceRow> findImagingQueueServices(
            @org.springframework.data.repository.query.Param("ids") java.util.Collection<java.util.UUID> ids);

    boolean existsByNameIgnoreCaseAndActiveTrue(String name);
    boolean existsByNameIgnoreCaseAndActiveTrueAndIdNot(String name, UUID id);
    @Modifying
    @Query("update ClinicServiceJpaEntity s set s.active = false where s.id = :serviceId and s.active = true")
    int deactivate(@Param("serviceId") UUID serviceId);
    List<ClinicServiceJpaEntity> findByActiveTrueOrderByNameAscIdAsc();

    List<ClinicServiceJpaEntity> findByActiveTrueAndOnlineBookableTrueOrderByNameAscIdAsc();

    @Query(value = """
            select exists(
                select 1 from service_orders
                where service_id = :serviceId
                  and order_status not in ('CANCELLED', 'RESULTS_AVAILABLE')
            ) or exists(
                select 1 from invoice_items ii
                join invoices i on i.id = ii.invoice_id
                where ii.service_id = :serviceId
                  and ii.voided_at is null
                  and i.status = 'OPEN'
                  and not exists(
                      select 1 from payment_attempts p
                      where p.id = ii.payment_attempt_id
                        and p.status = 'CONFIRMED'
                  )
            ) or exists(
                select 1 from appointments
                where service_id = :serviceId
                  and (
                      status in ('CHECKED_IN', 'IN_PROGRESS')
                      or (status = 'CONFIRMED' and occupied_until > :now)
                      or (status = 'AWAITING_PAYMENT' and payment_deadline > :now)
                  )
            )
            """, nativeQuery = true)
    boolean hasActiveReferences(@Param("serviceId") UUID serviceId, @Param("now") Instant now);
}
