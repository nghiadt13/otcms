package fu.fa26.sep490.g58.otcms_be.appointment.controller;

import fu.fa26.sep490.g58.otcms_be.appointment.service.AppointmentMutationImpactService;
import fu.fa26.sep490.g58.otcms_be.appointment.service.AppointmentReceptionQueueQueryService;
import fu.fa26.sep490.g58.otcms_be.appointment.service.AppointmentReceptionQueueQueryService.AppointmentSlotKey;
import fu.fa26.sep490.g58.otcms_be.appointment.service.AppointmentRescheduleCountQueryService;
import fu.fa26.sep490.g58.otcms_be.appointment.service.AppointmentSearchFilter;
import fu.fa26.sep490.g58.otcms_be.billing.service.AppointmentInvoicePaidStatusQueryService;
import fu.fa26.sep490.g58.otcms_be.appointment.service.AppointmentSearchPage;
import fu.fa26.sep490.g58.otcms_be.appointment.service.AppointmentSummary;
import fu.fa26.sep490.g58.otcms_be.appointment.exception.AppointmentQueryException;
import fu.fa26.sep490.g58.otcms_be.appointment.service.GetAppointmentsService;
import fu.fa26.sep490.g58.otcms_be.appointment.model.dto.response.AppointmentResponse;
import fu.fa26.sep490.g58.otcms_be.appointment.model.dto.response.AppointmentPageResponse;
import fu.fa26.sep490.g58.otcms_be.appointment.mapper.AppointmentMapper;
import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.common.web.CorrelationIdFilter;
import fu.fa26.sep490.g58.otcms_be.config.AppointmentBookingProperties;
import fu.fa26.sep490.g58.otcms_be.visit.service.ReceptionCounterClaimService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.DateTimeException;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@RestController
public class AppointmentQueryController {
    private static final Set<String> STATUSES = Set.of("CONFIRMED", "CHECKED_IN", "IN_PROGRESS", "COMPLETED", "CANCELLED", "NO_SHOW");
    private final GetAppointmentsService handler;
    private final AppointmentBookingProperties properties;
    private final AppointmentInvoicePaidStatusQueryService billingStatus;
    private final AppointmentRescheduleCountQueryService rescheduleCounts;
    private final AppointmentReceptionQueueQueryService receptionQueues;
    private final ReceptionCounterClaimService counterClaims;
    private final AppointmentMutationImpactService impactService;
    private final java.time.Clock clock;

    public AppointmentQueryController(GetAppointmentsService handler, AppointmentBookingProperties properties,
            AppointmentInvoicePaidStatusQueryService billingStatus,
            AppointmentRescheduleCountQueryService rescheduleCounts, java.time.Clock clock) {
        this(handler, properties, billingStatus, rescheduleCounts, clock, ignored -> Map.of(), null, null);
    }

    @Autowired
    public AppointmentQueryController(GetAppointmentsService handler, AppointmentBookingProperties properties,
            AppointmentInvoicePaidStatusQueryService billingStatus,
            AppointmentRescheduleCountQueryService rescheduleCounts, java.time.Clock clock,
            AppointmentReceptionQueueQueryService receptionQueues,
            ReceptionCounterClaimService counterClaims,
            AppointmentMutationImpactService impactService) {
        this.handler = handler; this.properties = properties; this.billingStatus = billingStatus;
        this.rescheduleCounts = rescheduleCounts; this.clock = clock;
        this.receptionQueues = receptionQueues; this.counterClaims = counterClaims;
        this.impactService = impactService;
    }

    @GetMapping("/api/v1/appointments")
    public ResponseEntity<AppointmentPageResponse> list(@AuthenticationPrincipal AuthenticatedAccount account,
            @RequestParam(required=false) String page, @RequestParam(required=false) String size,
            @RequestParam(required=false) String from, @RequestParam(required=false) String to,
            @RequestParam(required=false) String status, @RequestParam(required=false) String doctorId,
            @RequestParam(required=false) String patientProfileId,
            @RequestParam(required=false) String keyword,
            @RequestParam(required=false) String window, HttpServletRequest request) {
        int p = integer(page, 0), s = integer(size, 3);
        // p > 100000: offset phải nằm trong int của JPA (size <= 100), tránh 500 khi page cực lớn.
        if (p < 0 || p > 100000 || s < 1 || s > 100) throw invalid();
        LocalDate f = date(from), t = date(to);
        if (f != null && t != null && f.isAfter(t)) throw invalid();
        Instant lower = f == null ? null : f.atStartOfDay(properties.clinicTimeZone()).toInstant();
        Instant upper;
        try { upper = t == null ? null : t.plusDays(1).atStartOfDay(properties.clinicTimeZone()).toInstant(); }
        catch (DateTimeException ex) { throw invalid(); }
        String normalizedStatus = status == null ? null : status.toUpperCase(java.util.Locale.ROOT);
        if (normalizedStatus != null && !STATUSES.contains(normalizedStatus)) throw invalid();
        String normalizedKeyword = keyword == null || keyword.isBlank() ? null : keyword.trim();
        if (normalizedKeyword != null && normalizedKeyword.length() > 120) throw invalid();
        String patientWindow = window == null ? null : window.toUpperCase(java.util.Locale.ROOT);
        if (patientWindow != null && (!Set.of("UPCOMING", "PAST").contains(patientWindow)
                || account.accountRole() != AccountRole.PATIENT || normalizedStatus != null
                || doctorId != null)) throw invalid();
        AppointmentSearchPage result = handler.list(account.accountId(), account.accountRole(), new AppointmentSearchFilter(lower, upper, normalizedStatus,
                uuid(doctorId), uuid(patientProfileId), patientWindow, patientWindow == null ? null : clock.instant(), normalizedKeyword), p, s);
        var responses = result.items().stream().map(AppointmentMapper::toResponse).toList();
        var ids = responses.stream().map(AppointmentResponse::getId).toList();
        var paidByAppointment = billingStatus.paidStatus(ids);
        var feeStatusByAppointment = billingStatus.feeStatuses(ids);
        var reschedulesByAppointment = rescheduleCounts.countPatientReschedules(ids);
        var queueKeys = responses.stream()
                .map(item -> new AppointmentSlotKey(item.getId(), item.getStartTime(), item.getStatus()))
                .toList();
        var receptionQueueNumbers = receptionQueues.receptionQueueNumbers(queueKeys);
        var counterLabels = counterClaims == null ? Map.<UUID, String>of() : counterClaims.activeCounterLabels(ids);
        var unavailableIds = impactService == null ? Set.<UUID>of() : impactService.findUnavailabilityImpactedIds(ids);
        var refundEligibleIds = impactService == null ? Set.<UUID>of() : impactService.findRefundEligibleIds(ids);
        var items = responses.stream()
                .map(item -> item
                        .withExamFeePaid(item.getServicePrice() == null
                                ? null : paidByAppointment.getOrDefault(item.getId(), false))
                        .withPatientRescheduleStats(
                                reschedulesByAppointment.getOrDefault(item.getId(), 0),
                                AppointmentRescheduleCountQueryService.MAX_PATIENT_RESCHEDULES)
                        .withReceptionQueueInfo(
                                receptionQueueNumbers.get(item.getId()),
                                counterLabels.get(item.getId()))
                        .withDoctorUnavailable(unavailableIds.contains(item.getId()))
                        .withRefundEligible(refundEligibleIds.contains(item.getId()))
                        .withExamFeeStatus(item.getServicePrice() == null
                                ? null : feeStatusByAppointment.getOrDefault(item.getId(), "UNPAID")))
                .toList();
        return ResponseEntity.ok().header(CorrelationIdFilter.HEADER, CorrelationIdFilter.current(request))
                .body(new AppointmentPageResponse(items, result.page(), result.size(), result.totalElements(), result.totalPages()));
    }

    @GetMapping("/api/v1/appointments/{id}")
    public ResponseEntity<AppointmentResponse> detail(@PathVariable String id,
            @AuthenticationPrincipal AuthenticatedAccount account, HttpServletRequest request) {
        UUID appointmentId = uuid(id);
        AppointmentSummary result = handler.detail(account.accountId(), account.accountRole(), appointmentId);
        AppointmentResponse response = AppointmentMapper.toResponse(result);
        Boolean paid = response.getServicePrice() == null ? null
                : billingStatus.paidStatus(java.util.List.of(response.getId())).getOrDefault(response.getId(), false);
        String feeStatus = response.getServicePrice() == null ? null
                : billingStatus.feeStatuses(java.util.List.of(response.getId())).getOrDefault(response.getId(), "UNPAID");
        int rescheduleCount = rescheduleCounts.countPatientReschedules(response.getId());
        Integer receptionQueueNumber = receptionQueues
                .receptionQueueNumbers(List.of(new AppointmentSlotKey(
                        response.getId(), response.getStartTime(), response.getStatus())))
                .get(response.getId());
        String calledCounterLabel = counterClaims == null ? null
                : counterClaims.activeCounterLabels(List.of(response.getId())).get(response.getId());
        boolean doctorUnavailable = impactService != null
                && impactService.findUnavailabilityImpactedIds(List.of(response.getId())).contains(response.getId());
        boolean refundEligible = impactService != null
                && impactService.findRefundEligibleIds(List.of(response.getId())).contains(response.getId());
        // handler.detail above already checked the caller may see this appointment.
        AppointmentResponse.RefundInfo refund = impactService == null ? null : impactService.findRefund(response.getId())
                .map(r -> new AppointmentResponse.RefundInfo(r.method(), r.status(), r.pickupDate(), r.bankShortName(),
                        r.maskedAccountNumber(), r.receiptStatus()))
                .orElse(null);
        return ResponseEntity.ok().header(CorrelationIdFilter.HEADER, CorrelationIdFilter.current(request))
                .body(response.withExamFeePaid(paid)
                        .withPatientRescheduleStats(rescheduleCount, AppointmentRescheduleCountQueryService.MAX_PATIENT_RESCHEDULES)
                        .withReceptionQueueInfo(receptionQueueNumber, calledCounterLabel)
                        .withDoctorUnavailable(doctorUnavailable)
                        .withRefundEligible(refundEligible)
                        .withRefund(refund)
                        .withExamFeeStatus(feeStatus));
    }

    private static int integer(String raw, int fallback) {
        if (raw == null) return fallback;
        try { if (!raw.matches("0|[1-9][0-9]*")) throw invalid(); return Integer.parseInt(raw); }
        catch (NumberFormatException ex) { throw invalid(); }
    }
    private static LocalDate date(String raw) {
        if (raw == null) return null;
        LocalDate parsed;
        try { parsed = LocalDate.parse(raw); } catch (DateTimeException ex) { throw invalid(); }
        // Năm ảo (vd +999999999) vượt miền timestamp của DB, nên từ chối ở đây thay vì 500.
        if (parsed.getYear() < 1900 || parsed.getYear() > 2200) throw invalid();
        return parsed;
    }
    private static UUID uuid(String raw) {
        if (raw == null) return null;
        try { UUID id = UUID.fromString(raw); if (!id.toString().equalsIgnoreCase(raw)) throw invalid(); return id; }
        catch (IllegalArgumentException ex) { throw invalid(); }
    }
    private static AppointmentQueryException invalid() { return new AppointmentQueryException("VALIDATION_FAILED"); }
}
