package fu.fa26.sep490.g58.otcms_be.visit.repository;

import fu.fa26.sep490.g58.otcms_be.visit.model.ScheduledCarePersistenceData;
import jakarta.persistence.EntityManager;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Repository;

/** Persistence operations for atomic Visit workflow changes. */
@Repository
public class VisitWorkflowRepository {
    private final EntityManager entityManager;

    public VisitWorkflowRepository(EntityManager entityManager) { this.entityManager = entityManager; }

    public static class FollowUpEvidenceRow {
        private final UUID patientProfileId, originatingAppointmentId;
        private final boolean assigned, examinationCompleted, followUpIndicated;
        public FollowUpEvidenceRow(UUID patientProfileId, UUID originatingAppointmentId, boolean assigned,
                boolean examinationCompleted, boolean followUpIndicated) {
            this.patientProfileId = patientProfileId; this.originatingAppointmentId = originatingAppointmentId;
            this.assigned = assigned; this.examinationCompleted = examinationCompleted; this.followUpIndicated = followUpIndicated;
        }
        public UUID patientProfileId() { return patientProfileId; }
        public UUID originatingAppointmentId() { return originatingAppointmentId; }
        public boolean assigned() { return assigned; }
        public boolean examinationCompleted() { return examinationCompleted; }
        public boolean followUpIndicated() { return followUpIndicated; }
    }

    public FollowUpEvidenceRow findFollowUpEvidence(UUID visitId, UUID doctorId) {
        List<?> rows = entityManager.createNativeQuery("""
                select v.patient_profile_id, v.originating_appointment_id,
                    exists (select 1 from visit_assignments c where c.visit_id = v.id and c.doctor_profile_id = :doctorId and c.status in ('IN_PROGRESS', 'COMPLETED'))
                from visits v where v.id = :visitId
                """).setParameter("doctorId", doctorId).setParameter("visitId", visitId).getResultList();
        if (rows.isEmpty()) return null;
        Object[] row = (Object[]) rows.getFirst();
        // Clinical evidence is composed by the service through the Clinical public query, never this repository.
        return new FollowUpEvidenceRow((UUID) row[0], (UUID) row[1], (Boolean) row[2], false, false);
    }

    public boolean lockScheduledVisit(UUID visitId, UUID appointmentId, UUID patientId) {
        return entityManager.createNativeQuery("""
                select id from visits where id = :visitId and originating_appointment_id = :appointmentId
                  and patient_profile_id = :patientId and source = 'SCHEDULED' and status = 'OPEN' for update
                """).setParameter("visitId", visitId).setParameter("appointmentId", appointmentId)
                .setParameter("patientId", patientId).getResultStream().findFirst().isPresent();
    }

    public boolean hasActiveCare(UUID visitId) {
        Number count = (Number) entityManager.createNativeQuery("select count(*) from visit_assignments where visit_id = :visitId and status in ('RESERVED', 'IN_PROGRESS')")
                .setParameter("visitId", visitId).getSingleResult();
        return count.intValue() != 0;
    }

    /** The care interval ends at {@code expectedEnd}, which the caller keeps after {@code now} (CHECK ends_at > starts_at). */
    public void insertScheduledCare(UUID assignmentId, ScheduledCarePersistenceData command, Instant expectedEnd,
            Instant now) {
        entityManager.createNativeQuery("""
                insert into visit_assignments (id, visit_id, doctor_profile_id, starts_at, ends_at, status,
                    assigned_at, step_code, expected_duration_minutes)
                values (:id, :visitId, :doctorId, :now, :expectedEnd, 'IN_PROGRESS', :now, 'SCHEDULED_APPOINTMENT', :duration)
                """).setParameter("id", assignmentId).setParameter("visitId", command.visitId())
                .setParameter("doctorId", command.doctorProfileId()).setParameter("now", Timestamp.from(now))
                .setParameter("expectedEnd", Timestamp.from(expectedEnd))
                .setParameter("duration", command.expectedDurationMinutes()).executeUpdate();
    }

    public boolean closeCancellableVisit(ScheduledCarePersistenceData command) {
        Number changed = (Number) entityManager.createNativeQuery("""
                update visits v set status = 'CLOSED', updated_at = :now
                where v.id = :visitId and v.originating_appointment_id = :appointmentId and v.patient_profile_id = :patientId
                  and v.source = 'SCHEDULED' and v.status = 'OPEN'
                  and not exists (select 1 from visit_assignments c where c.visit_id = v.id and c.status in ('IN_PROGRESS', 'COMPLETED'))
                """).setParameter("now", Timestamp.from(command.occurredAt())).setParameter("visitId", command.visitId())
                .setParameter("appointmentId", command.appointmentId()).setParameter("patientId", command.patientProfileId()).executeUpdate();
        return changed.intValue() == 1;
    }

    public void releaseReservedCare(UUID visitId, Instant now) {
        entityManager.createNativeQuery("update visit_assignments set status = 'RELEASED', released_at = :now where visit_id = :visitId and status = 'RESERVED'")
                .setParameter("now", Timestamp.from(now)).setParameter("visitId", visitId).executeUpdate();
    }

    public boolean closeReschedulableVisit(ScheduledCarePersistenceData command) {
        Number changed = (Number) entityManager.createNativeQuery("""
                update visits v set status = 'CLOSED', updated_at = :now
                where v.id = :visitId and v.originating_appointment_id = :appointmentId and v.patient_profile_id = :patientId
                  and v.source = 'SCHEDULED' and v.status = 'OPEN'
                  and not exists (select 1 from visit_assignments c where c.visit_id = v.id and c.status = 'COMPLETED')
                """).setParameter("now", Timestamp.from(command.occurredAt())).setParameter("visitId", command.visitId())
                .setParameter("appointmentId", command.appointmentId()).setParameter("patientId", command.patientProfileId()).executeUpdate();
        return changed.intValue() == 1;
    }

    /** The scheduled visit was already closed before any care was completed (left the queue without an exam). */
    public boolean isClosedUnexaminedScheduledVisit(UUID visitId, UUID appointmentId, UUID patientId) {
        return entityManager.createNativeQuery("""
                select v.id from visits v where v.id = :visitId and v.originating_appointment_id = :appointmentId
                  and v.patient_profile_id = :patientId and v.source = 'SCHEDULED' and v.status = 'CLOSED'
                  and not exists (select 1 from visit_assignments c where c.visit_id = v.id and c.status = 'COMPLETED')
                """).setParameter("visitId", visitId).setParameter("appointmentId", appointmentId)
                .setParameter("patientId", patientId).getResultStream().findFirst().isPresent();
    }

    public void releaseActiveOrReservedCare(UUID visitId, Instant now) {
        entityManager.createNativeQuery("update visit_assignments set status = 'RELEASED', released_at = :now where visit_id = :visitId and status in ('RESERVED', 'IN_PROGRESS')")
                .setParameter("now", Timestamp.from(now)).setParameter("visitId", visitId).executeUpdate();
    }

    public UUID findActiveAssignment(UUID visitId, UUID doctorId) {
        return (UUID) entityManager.createNativeQuery("select id from visit_assignments where visit_id = :visitId and doctor_profile_id = :doctorId and status = 'IN_PROGRESS' order by assigned_at desc, id desc limit 1")
                .setParameter("visitId", visitId).setParameter("doctorId", doctorId).getSingleResult();
    }

    public boolean hasVisitFromAppointment(UUID appointmentId) {
        Number count = (Number) entityManager.createNativeQuery("select count(*) from visits where originating_appointment_id = :appointmentId")
                .setParameter("appointmentId", appointmentId).getSingleResult();
        return count.intValue() != 0;
    }

    public List<Object[]> findRecordedArrival(UUID appointmentId) {
        return entityManager.createNativeQuery("select a.patient_profile_id, r.arrived_at from appointments a join appointment_arrivals r on r.appointment_id = a.id where a.id = :appointmentId and r.arrived_at is not null")
                .setParameter("appointmentId", appointmentId).getResultList();
    }

    public void insertCheckInVisit(UUID visitId, CheckInData data) {
        entityManager.createNativeQuery("""
                insert into visits (id, patient_profile_id, source, originating_appointment_id, prior_appointment_id,
                    arrived_at, checked_in_at, created_by_account_id, status)
                values (:visitId, :patientId, 'SCHEDULED', :appointmentId, null, :arrivedAt, :checkedInAt, :actorId, 'OPEN')
                """).setParameter("visitId", visitId).setParameter("patientId", data.patientId()).setParameter("appointmentId", data.appointmentId())
                .setParameter("arrivedAt", Timestamp.from(data.arrivedAt())).setParameter("checkedInAt", Timestamp.from(data.checkedInAt()))
                .setParameter("actorId", data.actorId()).executeUpdate();
    }
    public static class CheckInData {
        private final UUID appointmentId, patientId, actorId; private final Instant arrivedAt, checkedInAt;
        public CheckInData(UUID appointmentId, UUID patientId, UUID actorId, Instant arrivedAt, Instant checkedInAt) {
            this.appointmentId = appointmentId; this.patientId = patientId; this.actorId = actorId;
            this.arrivedAt = arrivedAt; this.checkedInAt = checkedInAt;
        }
        public UUID appointmentId() { return appointmentId; }
        public UUID patientId() { return patientId; }
        public UUID actorId() { return actorId; }
        public Instant arrivedAt() { return arrivedAt; }
        public Instant checkedInAt() { return checkedInAt; }
    }

    public boolean hasConsistentCheckInEvidence(UUID appointmentId, UUID patientId, UUID visitId) {
        Boolean consistent = (Boolean) entityManager.createNativeQuery("""
                select exists (select 1 from visits v
                where v.id = :visitId and v.originating_appointment_id = :appointmentId and v.patient_profile_id = :patientId
                and v.source = 'SCHEDULED')
                """).setParameter("visitId", visitId).setParameter("appointmentId", appointmentId).setParameter("patientId", patientId).getSingleResult();
        return Boolean.TRUE.equals(consistent);
    }

}
