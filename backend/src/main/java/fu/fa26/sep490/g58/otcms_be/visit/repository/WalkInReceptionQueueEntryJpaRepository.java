package fu.fa26.sep490.g58.otcms_be.visit.repository;

import fu.fa26.sep490.g58.otcms_be.visit.model.entity.QueueEntryJpaEntity;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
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
    interface UnpaidAppointmentMatch {
        UUID getAppointmentId();
        UUID getPatientProfileId();
        String getPatientCode();
        String getFullName();
        String getPhoneCanonical();
    }

    interface CashClinicalVisitMatch {
        UUID getVisitId();
        UUID getPatientProfileId();
        String getFullName();
        String getPhoneCanonical();
    }

    @Query(value = "select a.id as appointmentId, a.patient_profile_id as patientProfileId, "
            + "p.patient_code as patientCode, p.full_name as fullName, p.phone_canonical as phoneCanonical "
            + "from appointments a "
            + "join patient_profiles p on p.id = a.patient_profile_id "
            + "where a.start_time >= :from and a.start_time < :to "
            + "and a.status = 'CONFIRMED' and a.visit_id is null "
            + "and ((:phoneSuffix <> '' and regexp_replace(coalesce(p.phone_canonical, ''), '\\D', '', 'g') like '%' || :phoneSuffix) "
            + "  or (:fullName <> '' and lower(trim(p.full_name)) = :fullName)) "
            + "order by a.start_time asc limit 10", nativeQuery = true)
    List<UnpaidAppointmentMatch> findTodayUnpaidAppointmentsByPhoneOrName(
            @Param("from") Instant from,
            @Param("to") Instant to,
            @Param("phoneSuffix") String phoneSuffix,
            @Param("fullName") String fullName);

    @Query(value = "select distinct v.id as visitId, v.patient_profile_id as patientProfileId, "
            + "p.full_name as fullName, p.phone_canonical as phoneCanonical "
            + "from visits v "
            + "join patient_profiles p on p.id = v.patient_profile_id "
            + "join service_order_rounds r on r.visit_id = v.id "
            + "join clinical_service_orders o on o.ordering_round_id = r.id "
            + "where r.cash_counter_queued_at is not null "
            + "and o.order_status <> 'CANCELLED' and o.payment_status <> 'PAID' "
            + "and ((:phoneSuffix <> '' and regexp_replace(coalesce(p.phone_canonical, ''), '\\D', '', 'g') like '%' || :phoneSuffix) "
            + "  or (:fullName <> '' and lower(trim(p.full_name)) = :fullName)) "
            + "limit 10", nativeQuery = true)
    List<CashClinicalVisitMatch> findOpenCashVisitsByPhoneOrName(
            @Param("phoneSuffix") String phoneSuffix,
            @Param("fullName") String fullName);

    @Query(value = "select pg_advisory_xact_lock(:lockKey)", nativeQuery = true)
    void lockDailySequence(@Param("lockKey") long lockKey);

    @Query(value = "select coalesce(max(queue_number), 0) from queue_entries "
            + "where stage = 'RECEPTION' and clinic_date = :clinicDate", nativeQuery = true)
    int findMaxQueueNumber(@Param("clinicDate") LocalDate clinicDate);

    @Query(value = "select * from queue_entries "
            + "where stage = 'RECEPTION' and clinic_date = :clinicDate "
            + "and status in ('WAITING', 'CALLED', 'ABSENT') and queue_number is not null "
            + "and (:search = '' or lower(coalesce(counter_display_name, '')) like '%' || :search || '%' "
            + "  or lower(coalesce(counter_phone, '')) like '%' || :search || '%' "
            + "  or cast(queue_number as text) like '%' || :search || '%')",
            countQuery = "select count(*) from queue_entries "
            + "where stage = 'RECEPTION' and clinic_date = :clinicDate "
            + "and status in ('WAITING', 'CALLED', 'ABSENT') and queue_number is not null "
            + "and (:search = '' or lower(coalesce(counter_display_name, '')) like '%' || :search || '%' "
            + "  or lower(coalesce(counter_phone, '')) like '%' || :search || '%' "
            + "  or cast(queue_number as text) like '%' || :search || '%')",
            nativeQuery = true)
    Page<QueueEntryJpaEntity> findActiveReceptionTicketsPage(
            @Param("clinicDate") LocalDate clinicDate,
            @Param("search") String search,
            Pageable pageable);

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
            + "where stage = 'RECEPTION' and appointment_id in (:appointmentIds) "
            + "and status in ('WAITING', 'CALLED', 'ABSENT') and queue_number is not null", nativeQuery = true)
    List<QueueEntryJpaEntity> findActiveByAppointmentIds(@Param("appointmentIds") Collection<UUID> appointmentIds);

    @Query(value = "select * from queue_entries "
            + "where stage = 'RECEPTION' and service_order_round_id = :roundId "
            + "and status in ('WAITING', 'CALLED', 'ABSENT') limit 1", nativeQuery = true)
    Optional<QueueEntryJpaEntity> findActiveByServiceOrderRoundId(@Param("roundId") UUID roundId);

    @Query(value = "select * from queue_entries "
            + "where stage = 'RECEPTION' and visit_id = :visitId "
            + "and status in ('WAITING', 'CALLED', 'ABSENT') limit 1", nativeQuery = true)
    Optional<QueueEntryJpaEntity> findActiveReceptionByVisitId(@Param("visitId") UUID visitId);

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
