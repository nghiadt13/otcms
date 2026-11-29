package fu.fa26.sep490.g58.otcms_be.clinical.service;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Date-based follow-up reminder candidates sourced from completed clinical examinations (UC42 / BR-63 / NF-09).
 * Doctors record an expected follow-up date only (no time slot or appointment booking); patients are reminded
 * before that date and once overdue if they have not yet booked or returned.
 */
public interface ClinicalFollowUpReminderCandidateService {
    record FollowUpCandidate(UUID visitId, UUID patientProfileId, String patientName, LocalDate followUpDate) { }

    /** Completed examinations whose expected follow-up date falls in {@code [fromDate, untilDate]} with no return yet. */
    List<FollowUpCandidate> upcomingFollowUps(LocalDate fromDate, LocalDate untilDate);

    /** Completed examinations whose expected follow-up date falls in {@code [sinceDate, today)} with no return yet. */
    List<FollowUpCandidate> overdueFollowUps(LocalDate today, LocalDate sinceDate);
}
