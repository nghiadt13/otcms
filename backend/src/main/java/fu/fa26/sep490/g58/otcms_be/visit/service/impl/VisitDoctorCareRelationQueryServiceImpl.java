package fu.fa26.sep490.g58.otcms_be.visit.service.impl;

import fu.fa26.sep490.g58.otcms_be.visit.repository.VisitCareAssignmentRepository;
import fu.fa26.sep490.g58.otcms_be.visit.repository.VisitExamQueueJpaRepository;
import fu.fa26.sep490.g58.otcms_be.visit.service.VisitDoctorCareRelationQueryService;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class VisitDoctorCareRelationQueryServiceImpl implements VisitDoctorCareRelationQueryService {
    private final VisitCareAssignmentRepository assignments;
    private final VisitExamQueueJpaRepository examQueue;
    public VisitDoctorCareRelationQueryServiceImpl(VisitCareAssignmentRepository assignments,
            VisitExamQueueJpaRepository examQueue) {
        this.assignments = assignments; this.examQueue = examQueue;
    }
    @Override public boolean hasCurrentCare(UUID doctorProfileId, UUID patientProfileId) {
        return doctorProfileId != null && patientProfileId != null && assignments.hasCurrentDoctorCare(doctorProfileId, patientProfileId);
    }
    @Override public boolean hasQueuedExam(UUID doctorProfileId, UUID patientProfileId) {
        return doctorProfileId != null && patientProfileId != null
                && examQueue.hasQueuedExamForPatient(doctorProfileId, patientProfileId);
    }
    @Override public boolean hasQueuedExamForVisit(UUID doctorProfileId, UUID visitId) {
        return doctorProfileId != null && visitId != null && examQueue.hasQueuedExamForVisit(doctorProfileId, visitId);
    }
}
