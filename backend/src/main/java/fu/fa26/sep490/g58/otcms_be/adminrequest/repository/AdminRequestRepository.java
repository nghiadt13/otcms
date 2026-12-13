package fu.fa26.sep490.g58.otcms_be.adminrequest.repository;

import fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestStatus;
import fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestType;
import fu.fa26.sep490.g58.otcms_be.adminrequest.model.entity.AdminRequestJpaEntity;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;

public interface AdminRequestRepository extends JpaRepository<AdminRequestJpaEntity, UUID> {
    Optional<AdminRequestJpaEntity> findFirstByRequestTypeAndInvoiceItemIdAndStatusOrderByCreatedAtDescIdDesc(
            AdminRequestType type, UUID invoiceItemId, AdminRequestStatus status);

    Optional<AdminRequestJpaEntity> findFirstByRequestTypeAndInvoiceItemIdOrderByCreatedAtDescIdDesc(
            AdminRequestType type, UUID invoiceItemId);

    List<AdminRequestJpaEntity> findAllByRequestTypeAndInvoiceItemIdInOrderByCreatedAtDescIdDesc(
            AdminRequestType type, Collection<UUID> invoiceItemIds);

    List<AdminRequestJpaEntity> findAllByRequestTypeAndInvoiceItemIdInAndStatusInOrderByCreatedAtDescIdDesc(
            AdminRequestType type, Collection<UUID> invoiceItemIds, Collection<AdminRequestStatus> statuses);

    List<AdminRequestJpaEntity> findAllByRequestTypeAndStatusOrderByCreatedAtAscIdAsc(
            AdminRequestType type, AdminRequestStatus status);

    Page<AdminRequestJpaEntity> findAllByRequestTypeAndStatusOrderByCreatedAtDescIdDesc(
            AdminRequestType type, AdminRequestStatus status, Pageable pageable);

    long countByRequestTypeAndStatus(AdminRequestType type, AdminRequestStatus status);

    List<AdminRequestJpaEntity> findAllByRequestTypeAndStatusOrderByCreatedAtDescIdDesc(
            AdminRequestType type, AdminRequestStatus status);

    List<AdminRequestJpaEntity> findAllByRequestTypeAndStaffProfileIdOrderByStartsAtAscCreatedAtDesc(
            AdminRequestType type, UUID staffProfileId);

    @Query("""
            select r from AdminRequestJpaEntity r
            where r.requestType = :type and r.staffProfileId = :staffId
              and (:status is null or r.status = :status)
            order by case when r.status = fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestStatus.PENDING then 0 else 1 end,
                     r.createdAt desc, r.id desc
            """)
    Page<AdminRequestJpaEntity> findShiftRequestsForStaffPaged(
            @Param("type") AdminRequestType type,
            @Param("staffId") UUID staffProfileId,
            @Param("status") AdminRequestStatus status,
            Pageable pageable);

    long countByRequestTypeAndStaffProfileIdAndStatus(
            AdminRequestType type, UUID staffProfileId, AdminRequestStatus status);

    @Query("select r from AdminRequestJpaEntity r where r.requestType = :type and r.staffProfileId = :staffId "
            + "and r.status in :statuses and r.startsAt < :to and r.endsAt > :from order by r.startsAt, r.id")
    List<AdminRequestJpaEntity> findOverlappingStaffRequests(@Param("type") AdminRequestType type,
            @Param("staffId") UUID staffId, @Param("statuses") Collection<AdminRequestStatus> statuses,
            @Param("from") Instant from, @Param("to") Instant to);

    @Query("select r from AdminRequestJpaEntity r where r.requestType = :type and r.staffProfileId in :staffIds "
            + "and r.status in :statuses and r.startsAt < :to and r.endsAt > :from order by r.staffProfileId, r.startsAt")
    List<AdminRequestJpaEntity> findActiveStaffIntervals(@Param("type") AdminRequestType type,
            @Param("staffIds") Collection<UUID> staffIds, @Param("statuses") Collection<AdminRequestStatus> statuses,
            @Param("from") Instant from, @Param("to") Instant to);

    @Query("select distinct r.staffProfileId from AdminRequestJpaEntity r where r.requestType = :type "
            + "and r.staffProfileId in :staffIds and r.status in :statuses "
            + "and r.startsAt <= :at and r.endsAt > :at")
    List<UUID> findUnavailableStaffProfileIdsAt(@Param("type") AdminRequestType type,
            @Param("staffIds") Collection<UUID> staffIds, @Param("statuses") Collection<AdminRequestStatus> statuses,
            @Param("at") Instant at);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from AdminRequestJpaEntity r where r.id = :id and r.requestType = :type")
    Optional<AdminRequestJpaEntity> lockByIdAndType(@Param("id") UUID id, @Param("type") AdminRequestType type);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from AdminRequestJpaEntity r where r.id = :id")
    Optional<AdminRequestJpaEntity> lockById(@Param("id") UUID id);
}
