package fu.fa26.sep490.g58.otcms_be.visit.repository;

import fu.fa26.sep490.g58.otcms_be.visit.model.entity.QueueEntryJpaEntity;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/**
 * Reception-queue rows of {@code queue_entries}. Every query filters {@code stage = 'RECEPTION'}: the exam queue
 * shares the table and the WAITING status. The old database trigger that wrote the queue history and checked the
 * actor account is gone; callers record the transition with AuditLogWriter (VisitAuditEntries) themselves.
 */
public interface WalkInReceptionQueueEntryJpaRepository extends JpaRepository<QueueEntryJpaEntity, UUID> {
    @Query(value = "select pg_advisory_xact_lock(:lockKey)", nativeQuery = true)
    void lockDailySequence(@Param("lockKey") long lockKey);

    @Query(value = "select coalesce(max(queue_number), 0) from queue_entries "
            + "where stage = 'RECEPTION' and clinic_date = :clinicDate", nativeQuery = true)
    int findMaxQueueNumber(@Param("clinicDate") LocalDate clinicDate);

    @Query(value = "select * from queue_entries "
            + "where stage = 'RECEPTION' and clinic_date = :clinicDate and queue_number is not null "
            + "order by queue_number asc", nativeQuery = true)
    List<QueueEntryJpaEntity> findTodayReceptionTickets(@Param("clinicDate") LocalDate clinicDate);

    @Query(value = "select * from queue_entries "
            + "where stage = 'RECEPTION' and clinic_date = :clinicDate and status in ('WAITING', 'CALLED', 'ABSENT') "
            + "and queue_number is not null order by queue_number asc", nativeQuery = true)
    List<QueueEntryJpaEntity> findActiveReceptionTickets(@Param("clinicDate") LocalDate clinicDate);

    @Query(value = "select * from queue_entries "
            + "where stage = 'RECEPTION' and ticket_token = :ticketToken limit 1", nativeQuery = true)
    Optional<QueueEntryJpaEntity> findByTicketToken(@Param("ticketToken") String ticketToken);

    @Query(value = "select * from queue_entries "
            + "where stage = 'RECEPTION' and appointment_id = :appointmentId "
            + "and status in ('WAITING', 'CALLED', 'ABSENT') limit 1", nativeQuery = true)
    Optional<QueueEntryJpaEntity> findActiveByAppointmentId(@Param("appointmentId") UUID appointmentId);

    @Query(value = "select * from queue_entries "
            + "where stage = 'RECEPTION' and service_order_round_id = :roundId "
            + "and status in ('WAITING', 'CALLED', 'ABSENT') limit 1", nativeQuery = true)
    Optional<QueueEntryJpaEntity> findActiveByServiceOrderRoundId(@Param("roundId") UUID roundId);

    @Query(value = "select * from queue_entries "
            + "where stage = 'RECEPTION' and id = :entryId for update", nativeQuery = true)
    Optional<QueueEntryJpaEntity> findReceptionByIdForUpdate(@Param("entryId") UUID entryId);

    @Query(value = "select count(*) from queue_entries "
            + "where stage = 'RECEPTION' and clinic_date = :clinicDate "
            + "and status = 'WAITING' and queue_number < :queueNumber", nativeQuery = true)
    long countWaitingAhead(@Param("clinicDate") LocalDate clinicDate, @Param("queueNumber") int queueNumber);

    @Query(value = "select id from queue_entries where visit_id = :visitId "
            + "and stage = 'RECEPTION' and status = 'WAITING' for update", nativeQuery = true)
    List<UUID> findWaitingReceptionIdsForUpdate(@Param("visitId") UUID visitId);

    @Modifying
    @Query(value = "update queue_entries set status = 'LEFT_RECEPTION', left_at = :leftAt, exit_reason = :reason "
            + "where id = :entryId and stage = 'RECEPTION' and status = 'WAITING'", nativeQuery = true)
    int leaveReception(@Param("entryId") UUID entryId, @Param("leftAt") Instant leftAt,
            @Param("reason") String reason);
}
