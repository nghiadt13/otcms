package fu.fa26.sep490.g58.otcms_be.appointment.service.impl;

import fu.fa26.sep490.g58.otcms_be.appointment.mapper.AppointmentAuditEntries;
import fu.fa26.sep490.g58.otcms_be.appointment.model.entity.AppointmentJpaEntity;
import fu.fa26.sep490.g58.otcms_be.common.audit.AuditLogWriter;
import fu.fa26.sep490.g58.otcms_be.appointment.repository.AppointmentJpaRepository;
import fu.fa26.sep490.g58.otcms_be.appointment.repository.AppointmentOccupancyRepository;
import fu.fa26.sep490.g58.otcms_be.appointment.service.AppointmentMutationImpactService;
import fu.fa26.sep490.g58.otcms_be.billing.model.RefundBanks;
import fu.fa26.sep490.g58.otcms_be.billing.service.BillingRefundService;
import fu.fa26.sep490.g58.otcms_be.billing.service.RefundBankVerificationService;
import fu.fa26.sep490.g58.otcms_be.notification.model.NotificationMessages;
import fu.fa26.sep490.g58.otcms_be.notification.service.NotificationPublisher;
import fu.fa26.sep490.g58.otcms_be.patient.service.AuthorizePatientProfileService;
import fu.fa26.sep490.g58.otcms_be.visit.service.VisitMutationImpactService;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import org.springframework.beans.factory.annotation.Autowired;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Appointment-owned read use case for Admin mutation safeguards. */
@Service
public class AppointmentMutationImpactServiceImpl implements AppointmentMutationImpactService {
    private static final ZoneId CLINIC_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private final AppointmentOccupancyRepository occupancy;
    private final AppointmentJpaRepository appointmentRepository;
    private final NotificationPublisher notifications;
    private final BillingRefundService billingRefund;
    private final AuthorizePatientProfileService patientAuthorization;
    private final VisitMutationImpactService visitImpact;
    private final Clock clock;
    private RefundBankVerificationService refundBankVerification;
    private AuditLogWriter audit;
    private fu.fa26.sep490.g58.otcms_be.billing.service.AppointmentInvoicePaidStatusQueryService invoicePaidStatus;
    private fu.fa26.sep490.g58.otcms_be.config.AppointmentBookingProperties bookingProperties;

    @Autowired(required = false)
    public void setRefundBankVerification(RefundBankVerificationService refundBankVerification) {
        this.refundBankVerification = refundBankVerification;
    }

    @Autowired(required = false)
    public void setAuditLogWriter(AuditLogWriter audit) {
        this.audit = audit;
    }

    @Autowired(required = false)
    public void setInvoicePaidStatus(
            fu.fa26.sep490.g58.otcms_be.billing.service.AppointmentInvoicePaidStatusQueryService invoicePaidStatus) {
        this.invoicePaidStatus = invoicePaidStatus;
    }

    @Autowired(required = false)
    public void setBookingProperties(
            fu.fa26.sep490.g58.otcms_be.config.AppointmentBookingProperties bookingProperties) {
        this.bookingProperties = bookingProperties;
    }

    public AppointmentMutationImpactServiceImpl(AppointmentOccupancyRepository occupancy,
            AppointmentJpaRepository appointmentRepository, NotificationPublisher notifications,
            BillingRefundService billingRefund, Clock clock) {
        this(occupancy, appointmentRepository, notifications, billingRefund, null, null, clock);
    }

    public AppointmentMutationImpactServiceImpl(AppointmentOccupancyRepository occupancy,
            AppointmentJpaRepository appointmentRepository, NotificationPublisher notifications,
            BillingRefundService billingRefund, AuthorizePatientProfileService patientAuthorization, Clock clock) {
        this(occupancy, appointmentRepository, notifications, billingRefund, patientAuthorization, null, clock);
    }

    @Autowired
    public AppointmentMutationImpactServiceImpl(AppointmentOccupancyRepository occupancy,
            AppointmentJpaRepository appointmentRepository, NotificationPublisher notifications,
            BillingRefundService billingRefund, AuthorizePatientProfileService patientAuthorization,
            VisitMutationImpactService visitImpact, Clock clock) {
        this.occupancy = occupancy;
        this.appointmentRepository = appointmentRepository;
        this.notifications = notifications;
        this.billingRefund = billingRefund;
        this.patientAuthorization = patientAuthorization;
        this.visitImpact = visitImpact;
        this.clock = clock;
    }

    /*
     * Invariant: a live payment hold (AWAITING_PAYMENT, deadline in the future) counts as a protected booking, so
     * shifts and service assignments cannot be changed under a patient who is paying. An Admin may be
     * blocked for at most the hold window by a booking no list shows.
     */

    @Override
    @Transactional(readOnly = true)
    public List<OccupiedBookingInterval> findProtectedBookingIntervals(UUID doctorId) {
        return occupancy.findProtectedBookingIntervals(doctorId, clock.instant()).stream()
                .map(row -> new OccupiedBookingInterval(toInstant(row[0]), toInstant(row[1])))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<OccupiedBookingInterval> findProtectedBookingIntervals(UUID doctorId, Instant fromInclusive,
            Instant toExclusive) {
        if (doctorId == null || fromInclusive == null || toExclusive == null || !fromInclusive.isBefore(toExclusive)) {
            throw new IllegalArgumentException("Doctor and positive booking interval are required");
        }
        Instant now = clock.instant();
        Map<UUID, OccupiedBookingInterval> byId = new LinkedHashMap<>();
        occupancy.findProtectedBookingIntervalsOverlapping(doctorId, fromInclusive, toExclusive, now)
                .forEach(row -> addInterval(byId, row));
        // A checked-in patient keeps waiting for the doctor after their slot when the queue runs late, so the slot
        // alone misses them. Count those of the same clinic day while the absence has not ended yet.
        if (toExclusive.isAfter(now)) {
            Instant dayStart = fromInclusive.atZone(CLINIC_ZONE).toLocalDate().atStartOfDay(CLINIC_ZONE).toInstant();
            occupancy.findCheckedInWaitingFrom(doctorId, dayStart, toExclusive)
                    .forEach(row -> addInterval(byId, row));
        }
        return byId.values().stream()
                .sorted(Comparator.comparing(OccupiedBookingInterval::startsAt)).toList();
    }

    private static void addInterval(Map<UUID, OccupiedBookingInterval> byId, Object[] row) {
        UUID id = UUID.fromString(row[0].toString());
        byId.putIfAbsent(id, new OccupiedBookingInterval(id, toInstant(row[1]), toInstant(row[2]), (String) row[3],
                row.length > 4 ? (String) row[4] : null, row.length > 5 ? (String) row[5] : null));
    }

    @Override
    @Transactional(readOnly = true)
    public long countBookingsForAssignment(UUID doctorId, UUID serviceId) {
        return occupancy.countBookingsForAssignment(doctorId, serviceId, clock.instant());
    }

    @Override
    @Transactional(readOnly = true)
    public boolean hasUpcomingLiveBookings(UUID patientProfileId) {
        return patientProfileId != null
                && occupancy.countUpcomingLiveBookingsForPatient(patientProfileId, clock.instant()) > 0;
    }

    @Override
    @Transactional
    public void markImpactedByUnavailability(List<UUID> appointmentIds, UUID unavailabilityRequestId, String doctorName) {
        if (appointmentIds == null || appointmentIds.isEmpty() || unavailabilityRequestId == null) {
            return;
        }
        List<AppointmentJpaEntity> impacted = appointmentRepository.findAllById(appointmentIds);
        List<AppointmentJpaEntity> toMark = new java.util.ArrayList<>();
        for (AppointmentJpaEntity appointment : impacted) {
            if ("CHECKED_IN".equals(appointment.getStatus())) {
                continue;
            }
            appointment.setUnavailabilityRequestId(unavailabilityRequestId);
            notifications.publishToPatient(
                    appointment.getPatientProfileId(),
                    NotificationMessages.appointmentDoctorUnavailable(
                            appointment.getId(), appointment.getStartTime(), doctorName));
            toMark.add(appointment);
        }
        appointmentRepository.saveAll(toMark);
    }

    @Override
    @Transactional
    public void scheduleRefundForUnavailability(UUID appointmentId, Instant refundAppointmentTime, String reason,
            UUID actorAccountId) {
        if (appointmentId == null || refundAppointmentTime == null) {
            throw new IllegalArgumentException("Appointment ID and refund time are required");
        }
        if (!refundAppointmentTime.isAfter(clock.instant())) {
            throw new IllegalArgumentException("Thời gian đến nhận hoàn tiền phải ở tương lai");
        }
        DayOfWeek dayOfWeek = refundAppointmentTime.atZone(CLINIC_ZONE).getDayOfWeek();
        if (dayOfWeek == DayOfWeek.SATURDAY || dayOfWeek == DayOfWeek.SUNDAY) {
            throw new IllegalArgumentException("Không thể hẹn nhận hoàn tiền vào Thứ 7 hoặc Chủ nhật");
        }
        AppointmentJpaEntity appointment = appointmentRepository.findById(appointmentId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy lịch hẹn"));
        if (!"CONFIRMED".equals(appointment.getStatus())) {
            throw new IllegalStateException("Chỉ có thể tạo yêu cầu hoàn tiền cho lịch hẹn đang ở trạng thái Đã đặt");
        }
        String refundReason = (reason == null || reason.isBlank())
                ? "Bác sĩ báo bận và không có bác sĩ thay thế"
                : reason.trim();
        LocalDate pickupDate = refundAppointmentTime.atZone(CLINIC_ZONE).toLocalDate();
        cancelForRefund(appointment, actorAccountId, "ADMIN",
                refundReason + " (Nhận tại phòng khám ngày " + pickupDate + ")");
        appointment.setUnavailabilityRequestId(null);
        appointmentRepository.save(appointment);

        // Stored as a counter refund with its pickup day, so reception can list who comes for their money that day.
        billingRefund.refundAppointmentFee(appointmentId, refundReason, appointment.getStartTime(),
                new BillingRefundService.CounterRefund(pickupDate));
        notifications.publishToPatient(
                appointment.getPatientProfileId(),
                NotificationMessages.appointmentRefundScheduled(appointmentId, refundAppointmentTime));
    }

    @Override
    @Transactional(readOnly = true)
    public Set<UUID> findUnavailabilityImpactedIds(List<UUID> appointmentIds) {
        if (appointmentIds == null || appointmentIds.isEmpty()) {
            return Set.of();
        }
        return appointmentRepository.findAllById(appointmentIds).stream()
                .filter(a -> a.getUnavailabilityRequestId() != null)
                .map(AppointmentJpaEntity::getId)
                .collect(Collectors.toSet());
    }

    @Override
    @Transactional
    public void enableRefundForUnavailability(UUID appointmentId) {
        if (appointmentId == null) {
            throw new IllegalArgumentException("Appointment ID is required");
        }
        AppointmentJpaEntity appointment = appointmentRepository.findById(appointmentId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy lịch hẹn"));
        if ("CHECKED_IN".equals(appointment.getStatus())) {
            // The patient cannot be examined by the absent doctor: close the waiting visit first (fails while the
            // exam has started), then unlink it so the booking is back to booked and the patient can choose.
            // The visit closes in its own transaction (see VisitMutationImpactServiceImpl): the DB rejects closing a
            // visit and unlinking it from its appointment in the same transaction.
            if (appointment.getVisitId() != null) {
                if (visitImpact == null) throw new IllegalStateException("Không thể rút bệnh nhân khỏi hàng đợi");
                visitImpact.cancelWaitingVisitForAppointmentCancellation(appointment.getVisitId(), clock.instant());
            }
            appointment.releaseCheckIn();
        } else if (!"CONFIRMED".equals(appointment.getStatus())) {
            throw new IllegalStateException(
                    "Chỉ có thể mở quyền hoàn tiền cho lịch hẹn đang ở trạng thái Đã đặt hoặc Đã tiếp nhận");
        }
        appointment.setRefundEligible(true);
        appointmentRepository.save(appointment);
        notifications.publishToPatient(
                appointment.getPatientProfileId(),
                NotificationMessages.appointmentRefundOffered(appointmentId, appointment.getStartTime()));
    }

    @Override
    @Transactional
    public void requestRefundByPatient(UUID appointmentId, UUID actorAccountId, BillingRefundService.RefundChoice choice,
            String otpCode, String reason) {
        if (appointmentId == null || actorAccountId == null || choice == null) {
            throw new IllegalArgumentException("Thông tin hoàn tiền không hợp lệ");
        }
        BillingRefundService.RefundChoice checked = switch (choice) {
            case BillingRefundService.CounterRefund counter -> checkPickupDate(counter);
            case BillingRefundService.BankTransferRefund bank -> checkBankAccount(bank);
        };
        AppointmentJpaEntity appointment = refundableAppointment(appointmentId, actorAccountId);
        if (checked instanceof BillingRefundService.BankTransferRefund) {
            // The code is counted in its own transaction, so a wrong code stays counted when this one rolls back.
            if (refundBankVerification == null) throw new IllegalStateException("Chưa hỗ trợ hoàn tiền chuyển khoản");
            refundBankVerification.consume(actorAccountId, otpCode);
        }
        String note = (reason == null || reason.isBlank()) ? "Bệnh nhân chọn hoàn tiền" : reason.trim();
        cancelForRefund(appointment, actorAccountId, "PATIENT", note + switch (checked) {
            case BillingRefundService.CounterRefund counter -> " (Nhận tại phòng khám ngày " + counter.pickupDate() + ")";
            case BillingRefundService.BankTransferRefund ignored -> " (Nhận bằng chuyển khoản)";
        });
        appointment.setUnavailabilityRequestId(null);
        appointment.setRefundEligible(false);
        appointmentRepository.save(appointment);

        if (checked instanceof BillingRefundService.CounterRefund counter) {
            billingRefund.refundAppointmentFee(appointmentId,
                    note + " (Hẹn đến nhận tiền ngày " + counter.pickupDate() + ")", appointment.getStartTime(), checked);
            Instant refundAt = counter.pickupDate().atTime(9, 0).atZone(CLINIC_ZONE).toInstant();
            notifications.publishToPatient(appointment.getPatientProfileId(),
                    NotificationMessages.appointmentRefundScheduled(appointmentId, refundAt));
        } else if (checked instanceof BillingRefundService.BankTransferRefund bank) {
            billingRefund.refundAppointmentFee(appointmentId, note + " (Nhận bằng chuyển khoản)",
                    appointment.getStartTime(), checked);
            notifications.publishToPatient(appointment.getPatientProfileId(),
                    NotificationMessages.appointmentRefundByTransferRequested(appointmentId,
                            RefundBanks.byBin(bank.bankBin()).map(RefundBanks.RefundBank::shortName).orElse(null),
                            "****" + bank.accountNumber().substring(bank.accountNumber().length() - 4)));
        }
    }

    /**
     * Cancelling a booking so its fee is refunded leaves the same audit row as an ordinary cancellation: who
     * cancelled it, the status change and why (including how the patient gets the money back).
     */
    private void cancelForRefund(AppointmentJpaEntity appointment, UUID actorAccountId, String actorType, String reason) {
        String before = appointment.getStatus();
        appointment.setStatus("CANCELLED");
        if (audit == null) return;
        audit.record(AppointmentAuditEntries.changed(appointment.getId(), actorAccountId, actorType, "CANCELLED",
                before, "CANCELLED", appointment.getDoctorProfileId(), appointment.getDoctorProfileId(),
                appointment.getStartTime(), appointment.getStartTime(), appointment.getEndTime(), appointment.getEndTime(),
                appointment.getVisitId(), appointment.getSourceVisitId(), reason, null, clock.instant()));
    }

    /** No transaction: the email is sent while no database transaction is open. */
    @Override
    public String sendRefundBankCode(UUID appointmentId, UUID actorAccountId) {
        if (appointmentId == null || actorAccountId == null) throw new IllegalArgumentException("Thông tin không hợp lệ");
        refundableAppointment(appointmentId, actorAccountId);
        if (refundBankVerification == null) throw new IllegalStateException("Chưa hỗ trợ hoàn tiền chuyển khoản");
        return refundBankVerification.issue(actorAccountId);
    }

    @Override
    @Transactional(readOnly = true)
    public java.util.Optional<BillingRefundService.AppointmentRefund> findRefund(UUID appointmentId) {
        return billingRefund.findAppointmentRefund(appointmentId);
    }

    @Override
    @Transactional
    public void confirmRefundReceiptByPatient(UUID appointmentId, UUID actorAccountId, boolean received) {
        if (appointmentId == null || actorAccountId == null) throw new IllegalArgumentException("Thông tin không hợp lệ");
        AppointmentJpaEntity appointment = appointmentRepository.findById(appointmentId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy lịch hẹn"));
        if (patientAuthorization != null) {
            patientAuthorization.authorize(actorAccountId, appointment.getPatientProfileId());
        }
        billingRefund.confirmAppointmentRefundReceipt(appointmentId, received, actorAccountId);
    }

    /** The patient's appointment, offered a refund (doctor absence) OR paid and >= 2 hours before start. */
    private AppointmentJpaEntity refundableAppointment(UUID appointmentId, UUID actorAccountId) {
        AppointmentJpaEntity appointment = appointmentRepository.findById(appointmentId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy lịch hẹn"));
        if (patientAuthorization != null) {
            patientAuthorization.authorize(actorAccountId, appointment.getPatientProfileId());
        }
        if (!"CONFIRMED".equals(appointment.getStatus())) {
            throw new IllegalStateException("Lịch hẹn chưa được mở quyền hoàn tiền hoặc đã thay đổi trạng thái");
        }
        if (appointment.isRefundEligible()) {
            return appointment;
        }
        long deadlineMinutes = bookingProperties == null ? 120L : bookingProperties.patientChangeDeadlineMinutes();
        boolean paid = invoicePaidStatus != null
                && Boolean.TRUE.equals(invoicePaidStatus.paidStatus(List.of(appointmentId)).get(appointmentId));
        Instant now = clock.instant();
        if (!paid || appointment.getStartTime().isBefore(now.plus(deadlineMinutes, java.time.temporal.ChronoUnit.MINUTES))) {
            throw new IllegalStateException("Lịch hẹn chưa đủ điều kiện hoàn tiền");
        }
        return appointment;
    }

    private BillingRefundService.CounterRefund checkPickupDate(BillingRefundService.CounterRefund counter) {
        LocalDate refundDate = counter.pickupDate();
        if (refundDate == null) throw new IllegalArgumentException("Thông tin hoàn tiền không hợp lệ");
        LocalDate today = LocalDate.now(clock.withZone(CLINIC_ZONE));
        if (!refundDate.isAfter(today)) {
            throw new IllegalArgumentException("Ngày đến nhận hoàn tiền phải sau ngày hôm nay");
        }
        DayOfWeek dayOfWeek = refundDate.getDayOfWeek();
        if (dayOfWeek == DayOfWeek.SATURDAY || dayOfWeek == DayOfWeek.SUNDAY) {
            throw new IllegalArgumentException("Không thể hẹn nhận hoàn tiền vào Thứ 7 hoặc Chủ nhật");
        }
        return counter;
    }

    /** Known bank, 6–19 digit account and the holder name as banks print it (upper case, no accents). */
    private static BillingRefundService.BankTransferRefund checkBankAccount(BillingRefundService.BankTransferRefund bank) {
        if (RefundBanks.byBin(bank.bankBin()).isEmpty()) throw new IllegalArgumentException("Ngân hàng không được hỗ trợ");
        String account = bank.accountNumber() == null ? "" : bank.accountNumber().replace(" ", "");
        if (!account.matches("[0-9]{6,19}")) throw new IllegalArgumentException("Số tài khoản không hợp lệ");
        String name = accountHolderName(bank.accountName());
        if (!name.matches("[A-Z]+( [A-Z]+)*") || name.length() > 100) {
            throw new IllegalArgumentException("Tên chủ tài khoản không hợp lệ");
        }
        return new BillingRefundService.BankTransferRefund(bank.bankBin(), account, name);
    }

    static String accountHolderName(String raw) {
        if (raw == null) return "";
        String plain = java.text.Normalizer.normalize(raw.replace('đ', 'd').replace('Đ', 'D'), java.text.Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "");
        return plain.trim().replaceAll("\\s+", " ").toUpperCase(java.util.Locale.ROOT);
    }

    @Override
    @Transactional(readOnly = true)
    public Set<UUID> findRefundEligibleIds(List<UUID> appointmentIds) {
        if (appointmentIds == null || appointmentIds.isEmpty()) {
            return Set.of();
        }
        return appointmentRepository.findAllById(appointmentIds).stream()
                .filter(AppointmentJpaEntity::isRefundEligible)
                .map(AppointmentJpaEntity::getId)
                .collect(Collectors.toSet());
    }

    private static Instant toInstant(Object value) {
        if (value instanceof Instant instant) return instant;
        if (value instanceof OffsetDateTime offsetDateTime) return offsetDateTime.toInstant();
        if (value instanceof Timestamp timestamp) return timestamp.toInstant();
        throw new IllegalStateException("Unexpected JPA timestamp value: " + value.getClass().getName());
    }
}
