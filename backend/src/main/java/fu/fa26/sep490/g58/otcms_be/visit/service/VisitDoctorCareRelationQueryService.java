package fu.fa26.sep490.g58.otcms_be.visit.service;

import java.util.UUID;

/** Current-care authorization fact only; does not grant historical access. */
public interface VisitDoctorCareRelationQueryService {
    boolean hasCurrentCare(UUID doctorProfileId, UUID patientProfileId);

    /**
     * The doctor's exam queue holds the patient's OPEN visit before the examination started (WAITING or CALLED).
     * Read-only fact: it lets the doctor prepare, never write; care itself still starts with the examination.
     */
    boolean hasQueuedExam(UUID doctorProfileId, UUID patientProfileId);

    /** As {@link #hasQueuedExam(UUID, UUID)} for one visit. */
    boolean hasQueuedExamForVisit(UUID doctorProfileId, UUID visitId);
}
