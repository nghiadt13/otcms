package fu.fa26.sep490.g58.otcms_be.clinical.service.impl;

import fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalFollowUpReminderCandidateService;
import java.sql.Date;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ClinicalFollowUpReminderCandidateServiceImpl implements ClinicalFollowUpReminderCandidateService {
    private static final String BASE_SELECT = """
            SELECT e.visit_id, v.patient_profile_id, p.full_name, e.follow_up_date
            FROM examinations e
            JOIN visits v ON v.id = e.visit_id
            JOIN patient_profiles p ON p.id = v.patient_profile_id
            WHERE e.status = 'COMPLETED'
              AND e.follow_up_date IS NOT NULL
              AND NOT EXISTS (
                  SELECT 1 FROM appointments a
                  WHERE a.patient_profile_id = v.patient_profile_id
                    AND a.status IN ('CONFIRMED', 'CHECKED_IN', 'IN_PROGRESS', 'COMPLETED')
                    AND a.created_at > v.arrived_at
              )
              AND NOT EXISTS (
                  SELECT 1 FROM visits nv
                  WHERE nv.patient_profile_id = v.patient_profile_id
                    AND nv.id <> v.id
                    AND nv.arrived_at > v.arrived_at
                    AND nv.status <> 'CANCELLED'
              )
            """;

    private final JdbcTemplate jdbc;

    public ClinicalFollowUpReminderCandidateServiceImpl(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    @Transactional(readOnly = true)
    public List<FollowUpCandidate> upcomingFollowUps(LocalDate fromDate, LocalDate untilDate) {
        if (fromDate == null || untilDate == null || untilDate.isBefore(fromDate)) return List.of();
        String sql = BASE_SELECT + " AND e.follow_up_date >= ? AND e.follow_up_date <= ? ORDER BY e.follow_up_date ASC, e.visit_id ASC";
        return jdbc.query(sql, (rs, rowNum) -> new FollowUpCandidate(
                rs.getObject("visit_id", UUID.class),
                rs.getObject("patient_profile_id", UUID.class),
                rs.getString("full_name"),
                rs.getDate("follow_up_date").toLocalDate()),
                Date.valueOf(fromDate), Date.valueOf(untilDate));
    }

    @Override
    @Transactional(readOnly = true)
    public List<FollowUpCandidate> overdueFollowUps(LocalDate today, LocalDate sinceDate) {
        if (today == null || sinceDate == null || !sinceDate.isBefore(today)) return List.of();
        String sql = BASE_SELECT + " AND e.follow_up_date >= ? AND e.follow_up_date < ? ORDER BY e.follow_up_date ASC, e.visit_id ASC";
        return jdbc.query(sql, (rs, rowNum) -> new FollowUpCandidate(
                rs.getObject("visit_id", UUID.class),
                rs.getObject("patient_profile_id", UUID.class),
                rs.getString("full_name"),
                rs.getDate("follow_up_date").toLocalDate()),
                Date.valueOf(sinceDate), Date.valueOf(today));
    }
}
