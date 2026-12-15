package fu.fa26.sep490.g58.otcms_be.appointment.repository;

import fu.fa26.sep490.g58.otcms_be.appointment.mapper.AppointmentRowMapper;
import fu.fa26.sep490.g58.otcms_be.appointment.model.entity.AppointmentJpaEntity;
import fu.fa26.sep490.g58.otcms_be.appointment.model.AppointmentOccupancy;
import fu.fa26.sep490.g58.otcms_be.appointment.model.DoctorBookingOccupancy;
import fu.fa26.sep490.g58.otcms_be.appointment.model.AvailabilityInterval;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.repository.query.Param;

/**
 * Occupancy reads. AWAITING_PAYMENT holds occupy a doctor slot only while payment_deadline is still in the future
 * (":now" comes from the injected Clock); PAYMENT_EXPIRED never occupies. The DB EXCLUDE constraint has no clock,
 * so CreateAppointmentServiceImpl releases lapsed holds before inserting.
 */
public interface AppointmentOccupancyRepository extends JpaRepository<AppointmentJpaEntity, UUID> {
    @Query(value = """
            select a.start_time, a.occupied_until from appointments a
            where a.doctor_profile_id = :doctorId and (a.status in ('CONFIRMED', 'CHECKED_IN')
                  or (a.status = 'AWAITING_PAYMENT' and a.payment_deadline > :now))
            order by a.start_time, a.id
            """, nativeQuery = true)
    List<Object[]> findProtectedBookingIntervals(@Param("doctorId") UUID doctorId, @Param("now") Instant now);

    @Query(value = """
            select a.id, a.start_time, a.occupied_until, a.status, pp.full_name, cs.name
            from appointments a
            left join patient_profiles pp on pp.id = a.patient_profile_id
            left join clinic_services cs on cs.id = a.service_id
            where a.doctor_profile_id = :doctorId and a.start_time < :toExclusive
              and a.occupied_until > :fromInclusive
              and (a.status in ('CONFIRMED', 'CHECKED_IN')
                   or (a.status = 'AWAITING_PAYMENT' and a.payment_deadline > :now))
            order by a.start_time, a.id
            """, nativeQuery = true)
    List<Object[]> findProtectedBookingIntervalsOverlapping(@Param("doctorId") UUID doctorId,
            @Param("fromInclusive") Instant fromInclusive, @Param("toExclusive") Instant toExclusive,
            @Param("now") Instant now);

    /**
     * Checked-in patients of the doctor whose slot started in [dayStart, toExclusive): they still wait for this doctor
     * even after their slot has passed (the queue runs late), so an absence inside that day affects them.
     */
    @Query(value = """
            select a.id, a.start_time, a.occupied_until, a.status, pp.full_name, cs.name
            from appointments a
            left join patient_profiles pp on pp.id = a.patient_profile_id
            left join clinic_services cs on cs.id = a.service_id
            where a.doctor_profile_id = :doctorId and a.status = 'CHECKED_IN'
              and a.start_time >= :dayStart and a.start_time < :toExclusive
            order by a.start_time, a.id
            """, nativeQuery = true)
    List<Object[]> findCheckedInWaitingFrom(@Param("doctorId") UUID doctorId,
            @Param("dayStart") Instant dayStart, @Param("toExclusive") Instant toExclusive);

    @Query(value = """
            select count(*) > 0 from appointments a
            where a.patient_profile_id = :patientProfileId
              and a.status in ('CONFIRMED', 'CHECKED_IN', 'IN_PROGRESS', 'COMPLETED')
              and a.start_time >= :sessionFrom and a.start_time < :sessionTo
              and (cast(:excludedAppointmentId as uuid) is null or a.id <> cast(:excludedAppointmentId as uuid))
            """, nativeQuery = true)
    boolean existsActiveBookingInSession(
            @Param("patientProfileId") UUID patientProfileId,
            @Param("sessionFrom") Instant sessionFrom,
            @Param("sessionTo") Instant sessionTo,
            @Param("excludedAppointmentId") UUID excludedAppointmentId);

    @Query(value = """
            select count(*) from appointments a where a.doctor_profile_id = :doctorId
              and a.service_id = :serviceId and (a.status in ('CONFIRMED', 'CHECKED_IN')
                   or (a.status = 'AWAITING_PAYMENT' and a.payment_deadline > :now))
            """, nativeQuery = true)
    long countBookingsForAssignment(@Param("doctorId") UUID doctorId, @Param("serviceId") UUID serviceId,
            @Param("now") Instant now);

    @Query(value = """
            select count(*) from appointments a
            where a.patient_profile_id = :patientProfileId
              and a.start_time > :now
              and (a.status in ('CONFIRMED', 'CHECKED_IN')
                   or (a.status = 'AWAITING_PAYMENT' and a.payment_deadline > :now))
            """, nativeQuery = true)
    long countUpcomingLiveBookingsForPatient(@Param("patientProfileId") UUID patientProfileId,
            @Param("now") Instant now);

    @Query(value = """
            select a.patient_profile_id, a.visit_id, a.doctor_profile_id, a.status,
                   a.start_time, a.end_time, a.occupied_until,
                   (select max(al.occurred_at) from audit_logs al
                     where al.source = 'appointment_audits' and al.entity_id = a.id and al.action = 'STATUS_CHANGED'
                       and al.after_state->>'status' = 'COMPLETED') as completed_at
            from appointments a where a.id = :appointmentId
            """, nativeQuery = true)
    List<Object[]> findVisitLinkEvidence(@Param("appointmentId") UUID appointmentId);

    @Query(value = """
            select id, doctor_profile_id, start_time, occupied_until
            from appointments
            where doctor_profile_id in (:doctorIds)
              and (status in ('CONFIRMED', 'CHECKED_IN', 'IN_PROGRESS', 'COMPLETED')
                   or (status = 'AWAITING_PAYMENT' and payment_deadline > :now))
              and start_time < :toExclusive and occupied_until > :fromInclusive
              and (cast(:excludedAppointmentId as uuid) is null or id <> cast(:excludedAppointmentId as uuid))
            order by doctor_profile_id, start_time, id
            """, nativeQuery = true)
    List<Object[]> findOccupancyRows(@Param("doctorIds") Collection<UUID> doctorIds,
            @Param("fromInclusive") Timestamp fromInclusive, @Param("toExclusive") Timestamp toExclusive,
            @Param("excludedAppointmentId") UUID excludedAppointmentId, @Param("now") Instant now);

    @Query(value = """
            select start_time, occupied_until, status
            from appointments
            where doctor_profile_id = :doctorId
              and (status in ('CONFIRMED', 'CHECKED_IN', 'IN_PROGRESS', 'COMPLETED')
                   or (status = 'AWAITING_PAYMENT' and payment_deadline > :now))
              and start_time < :toExclusive and occupied_until > :fromInclusive
            order by start_time, id
            """, nativeQuery = true)
    List<Object[]> findSlotViewRows(@Param("doctorId") UUID doctorId,
            @Param("fromInclusive") Timestamp fromInclusive, @Param("toExclusive") Timestamp toExclusive,
            @Param("now") Instant now);

    default List<DoctorBookingOccupancy> findBookingOccupanciesForShift(UUID doctorId, Instant fromInclusive,
            Instant toExclusive, Instant now) {
        if (doctorId == null || fromInclusive == null || toExclusive == null || now == null
                || !fromInclusive.isBefore(toExclusive)) {
            throw new IllegalArgumentException("Doctor and positive shift interval are required");
        }
        return findSlotViewRows(doctorId, Timestamp.from(fromInclusive), Timestamp.from(toExclusive), now).stream()
                .map(row -> new DoctorBookingOccupancy(AppointmentRowMapper.instant(row[0]),
                        AppointmentRowMapper.instant(row[1]), (String) row[2]))
                .toList();
    }

    default List<AppointmentOccupancy> findOccupiedIntervals(Collection<UUID> doctorProfileIds,
            Instant fromInclusive, Instant toExclusive, UUID excludedAppointmentId, Instant now) {
        if (doctorProfileIds == null || doctorProfileIds.isEmpty() || doctorProfileIds.stream().anyMatch(id -> id == null)
                || fromInclusive == null || toExclusive == null || now == null || !fromInclusive.isBefore(toExclusive)) {
            throw new IllegalArgumentException("Doctor IDs and a positive bounded interval are required");
        }
        return findOccupancyRows(doctorProfileIds.stream().distinct().sorted().toList(),
                Timestamp.from(fromInclusive), Timestamp.from(toExclusive), excludedAppointmentId, now)
                .stream().map(row -> new AppointmentOccupancy(AppointmentRowMapper.uuid(row[0]),
                        AppointmentRowMapper.uuid(row[1]), new AvailabilityInterval(
                        AppointmentRowMapper.instant(row[2]), AppointmentRowMapper.instant(row[3])))).toList();
    }
}
