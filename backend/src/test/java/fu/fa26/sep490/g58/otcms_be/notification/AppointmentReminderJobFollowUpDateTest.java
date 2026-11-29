package fu.fa26.sep490.g58.otcms_be.notification;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import fu.fa26.sep490.g58.otcms_be.appointment.service.AppointmentReminderCandidateService;
import fu.fa26.sep490.g58.otcms_be.auth.service.NotificationRecipientDirectory;
import fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalFollowUpReminderCandidateService;
import fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalFollowUpReminderCandidateService.FollowUpCandidate;
import fu.fa26.sep490.g58.otcms_be.notification.model.NotificationMessages;
import fu.fa26.sep490.g58.otcms_be.notification.repository.NotificationRepository;
import fu.fa26.sep490.g58.otcms_be.notification.service.impl.AppointmentReminderJob;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Unit tests for date-only clinical follow-up reminders and overdue notices (UC42 / BR-63 / NF-09). */
class AppointmentReminderJobFollowUpDateTest {
    private static final Instant NOW = Instant.parse("2026-11-28T02:00:00Z"); // 2026-11-28 09:00 Asia/Ho_Chi_Minh

    @Test
    void sendsUpcomingAndOverdueDateBasedFollowUpRemindersOnceEach() {
        var apptCandidates = mock(AppointmentReminderCandidateService.class);
        var clinicalCandidates = mock(ClinicalFollowUpReminderCandidateService.class);
        var notifications = mock(NotificationRepository.class);
        var recipients = mock(NotificationRecipientDirectory.class);

        UUID upcomingVisit = UUID.randomUUID();
        UUID overdueVisit = UUID.randomUUID();
        UUID patientProfile = UUID.randomUUID();
        UUID patientAccount = UUID.randomUUID();

        when(apptCandidates.upcoming(any(), any())).thenReturn(List.of());
        when(apptCandidates.overdueFollowUps(any(), any())).thenReturn(List.of());
        when(clinicalCandidates.upcomingFollowUps(LocalDate.of(2026, 11, 28), LocalDate.of(2026, 12, 1)))
                .thenReturn(List.of(new FollowUpCandidate(upcomingVisit, patientProfile, "Nguyễn Văn An", LocalDate.of(2026, 11, 30))));
        when(clinicalCandidates.overdueFollowUps(LocalDate.of(2026, 11, 28), LocalDate.of(2026, 10, 29)))
                .thenReturn(List.of(new FollowUpCandidate(overdueVisit, patientProfile, "Nguyễn Văn An", LocalDate.of(2026, 11, 25))));
        when(recipients.patientAccount(patientProfile)).thenReturn(Optional.of(patientAccount));

        Set<String> insertedKeys = new HashSet<>();
        when(notifications.insertIfAbsent(any(), eq(patientAccount), any(), any(), any(), any(), any(), eq(NOW), any()))
                .thenAnswer(inv -> insertedKeys.add(inv.getArgument(8)) ? 1 : 0);

        var job = new AppointmentReminderJob(apptCandidates, clinicalCandidates, notifications, recipients,
                Clock.fixed(NOW, ZoneOffset.UTC), true, 24, 3);

        var first = job.runOnce();
        assertEquals(1, first.reminders());
        assertEquals(1, first.overdue());
        assertEquals(0, first.skipped());

        verify(notifications).insertIfAbsent(any(), eq(patientAccount), eq(NotificationMessages.FOLLOW_UP_REMINDER),
                eq("Nhắc lịch tái khám"),
                eq("Nhắc tái khám: Nguyễn Văn An có mốc hẹn tái khám dự kiến ngày 30/11/2026, vui lòng đặt lịch khám."),
                eq("VISIT"), eq(upcomingVisit), eq(NOW),
                eq("FOLLOW_UP_REMINDER:visit:" + upcomingVisit + ":2026-11-30"));
        verify(notifications).insertIfAbsent(any(), eq(patientAccount), eq(NotificationMessages.FOLLOW_UP_OVERDUE),
                eq("Quá hạn tái khám"),
                eq("Nguyễn Văn An chưa quay lại theo mốc tái khám ngày 25/11/2026, vui lòng liên hệ phòng khám để đặt lịch."),
                eq("VISIT"), eq(overdueVisit), eq(NOW),
                eq("FOLLOW_UP_OVERDUE:visit:" + overdueVisit + ":2026-11-25"));

        // Second run must be deduplicated
        var second = job.runOnce();
        assertEquals(0, second.reminders());
        assertEquals(0, second.overdue());
        assertEquals(2, second.skipped());
    }
}
