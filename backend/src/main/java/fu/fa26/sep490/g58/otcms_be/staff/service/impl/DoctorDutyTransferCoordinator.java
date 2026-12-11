package fu.fa26.sep490.g58.otcms_be.staff.service.impl;

import fu.fa26.sep490.g58.otcms_be.appointment.service.AppointmentDutyTransferService;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.service.ServiceDoctorAssignmentQueryService;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.response.DutyTransferPreview;
import fu.fa26.sep490.g58.otcms_be.staff.model.entity.DoctorWorkShiftJpaEntity;
import fu.fa26.sep490.g58.otcms_be.staff.repository.DoctorWorkShiftRepository;
import fu.fa26.sep490.g58.otcms_be.staff.repository.StaffProfileRepository;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffScheduleAvailabilityService;
import fu.fa26.sep490.g58.otcms_be.notification.model.NotificationMessage;
import fu.fa26.sep490.g58.otcms_be.notification.service.NotificationPublisher;
import fu.fa26.sep490.g58.otcms_be.visit.service.VisitCareReservationQueryService;
import fu.fa26.sep490.g58.otcms_be.visit.service.VisitDutyTransferService;
import java.time.Instant;
import java.time.Clock;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;

/** Coordinates feature-owned reads and writes within the staff mutation transaction. */
@Service
public class DoctorDutyTransferCoordinator {
    private final AppointmentDutyTransferService appointments;
    private final VisitDutyTransferService visits;
    private final VisitCareReservationQueryService reservations;
    private final ServiceDoctorAssignmentQueryService assignments;
    private final DoctorWorkShiftRepository shifts;
    private final StaffProfileRepository profiles;
    private final NotificationPublisher notifications;
    private final StaffScheduleAvailabilityService availability;
    private final Clock clock;

    public DoctorDutyTransferCoordinator(AppointmentDutyTransferService appointments, VisitDutyTransferService visits,
            VisitCareReservationQueryService reservations, ServiceDoctorAssignmentQueryService assignments,
            DoctorWorkShiftRepository shifts, StaffProfileRepository profiles, NotificationPublisher notifications,
            StaffScheduleAvailabilityService availability, Clock clock) {
        this.appointments = appointments;
        this.visits = visits;
        this.reservations = reservations;
        this.assignments = assignments;
        this.shifts = shifts;
        this.profiles = profiles;
        this.notifications = notifications;
        this.availability = availability;
        this.clock = clock;
    }

    public record Plan(DutyTransferPreview preview, boolean existingShift, UUID targetRoomId) { }

    public Plan plan(DoctorWorkShiftJpaEntity source, UUID target, Instant from, Instant to) {
        var targetShifts = shifts.findAllByDoctorProfileIdOrderByStartsAtAscIdAsc(target);
        var covering = targetShifts.stream().filter(s -> covers(s.startsAt(), s.endsAt(), from, to)).findFirst();
        boolean existing = covering.isPresent();
        UUID targetRoom = covering.map(DoctorWorkShiftJpaEntity::roomId).orElse(source.roomId());
        var items = new ArrayList<DutyTransferPreview.Item>();
        boolean sourceRoomInUse = source.roomId() != null && visits.lockAndHasActiveRoomUse(source.roomId());
        if (sourceRoomInUse && !from.isAfter(clock.instant()) && to.isAfter(clock.instant())
                && source.roomId().equals(targetRoom)) {
            items.add(blocked(from, to, "Phòng đang được sử dụng cho lượt khám hoặc trả kết quả."));
        }
        if (!existing && targetShifts.stream().anyMatch(s -> overlaps(s.startsAt(), s.endsAt(), from, to))) {
            items.add(blocked(from, to, "Bác sĩ nhận có ca trùng một phần khung trực."));
        } else if (!existing && source.roomId() != null
                && shifts.existsRoomOverlap(source.roomId(), from, to, source.id())) {
            items.add(blocked(from, to, "Phòng đã được phân công trong khung trực."));
        }
        if (availability.findSchedules(List.of(target), from, to).stream()
                .flatMap(schedule -> schedule.unavailableIntervals().stream())
                .anyMatch(interval -> overlaps(interval.startsAt(), interval.endsAt(), from, to))) {
            items.add(blocked(from, to,
                    "Bác sĩ nhận đã được duyệt báo nghỉ/báo bận trong khung giờ này. Vui lòng chọn bác sĩ khác."));
        }
        var candidates = appointments.findCandidates(source.doctorProfileId(), from, to);
        var candidateIds = candidates.stream().map(AppointmentDutyTransferService.Candidate::appointmentId).toList();
        var ongoing = visits.findOngoingCalledVisits(source.doctorProfileId(), from, to);
        var ongoingAppointmentIds = ongoing.stream().map(VisitDutyTransferService.OngoingCalledVisit::appointmentId)
                .filter(java.util.Objects::nonNull).toList();
        for (var visit : ongoing) {
            if (visit.appointmentId() == null || !candidateIds.contains(visit.appointmentId())) {
                items.add(new DutyTransferPreview.Item(visit.appointmentId(), visit.startsAt(), to,
                        "RETAIN", "Bác sĩ cũ tiếp tục lượt khám đã được gọi."));
            }
        }
        var sourceCare = reservations.findActiveCareReservations(List.of(source.doctorProfileId()), from, to);
        for (var care : sourceCare) {
            if ((care.linkedAppointmentId() == null && ongoing.stream().noneMatch(v -> v.visitId().equals(care.visitId())))
                    || (care.linkedAppointmentId() != null && !candidateIds.contains(care.linkedAppointmentId())
                        && !ongoingAppointmentIds.contains(care.linkedAppointmentId()))) {
                items.add(blocked(care.startsAt(), care.endsAt(), "Lượt khám đang hoạt động cần xử lý riêng."));
            }
        }
        for (var c : candidates) {
            var state = visits.inspect(c.appointmentId(), source.doctorProfileId());
            String kind = state.disposition().name();
            String reason = null;
            String disposition = "TRANSFER";
            if ("IN_PROGRESS".equals(c.status()) && "NO_VISIT".equals(kind)) {
                disposition = "BLOCKED";
                reason = "Lịch đang khám nhưng không tìm thấy lượt khám.";
            } else if ("CONTINUE".equals(kind) || "IN_PROGRESS".equals(c.status())) {
                disposition = "RETAIN";
            } else if ("BLOCKED".equals(kind)) {
                disposition = "BLOCKED";
                reason = state.reason();
            } else if ("CHECKED_IN".equals(c.status()) && "NO_VISIT".equals(kind)) {
                disposition = "BLOCKED";
                reason = "Lịch đã check-in nhưng không tìm thấy lượt khám.";
            } else if ("AWAITING_PAYMENT".equals(c.status())) {
                disposition = "BLOCKED";
                reason = "Lịch đang chờ thanh toán cần được xử lý trước.";
            } else if ("WAITING".equals(kind) && !c.occupiedUntil().isAfter(clock.instant())) {
                disposition = "BLOCKED";
                reason = "Giờ hẹn đã kết thúc; cần xử lý lại thời gian khám.";
            } else if (!assignments.findActiveDoctorProfileIds(c.serviceId()).contains(target)) {
                disposition = "BLOCKED";
                reason = "Bác sĩ nhận chưa được phân công dịch vụ.";
            } else if (availability.findSchedules(List.of(target), c.startsAt(), c.occupiedUntil()).stream()
                    .flatMap(schedule -> schedule.unavailableIntervals().stream())
                    .anyMatch(interval -> overlaps(interval.startsAt(), interval.endsAt(), c.startsAt(), c.occupiedUntil()))) {
                disposition = "BLOCKED";
                reason = "Bác sĩ nhận đã báo không thể làm việc trong khoảng lịch hẹn.";
            } else if (!(existing && covers(covering.get().startsAt(), covering.get().endsAt(), c.startsAt(), c.occupiedUntil()))
                    && !(!existing && covers(from, to, c.startsAt(), c.occupiedUntil()))) {
                disposition = "BLOCKED";
                reason = "Ca của bác sĩ nhận không bao phủ toàn bộ lịch hẹn.";
            } else if (existing && covering.get().blockedSlotStarts().contains(c.startsAt())) {
                disposition = "BLOCKED";
                reason = "Thời điểm tiếp nhận đã bị khóa.";
            } else if (appointments.hasDoctorConflict(target, c.startsAt(), c.occupiedUntil(), c.appointmentId())
                    || reservations.findActiveCareReservations(List.of(target), c.startsAt(), c.occupiedUntil()).stream()
                            .anyMatch(r -> !c.appointmentId().equals(r.linkedAppointmentId()))
                    || !visits.findOngoingCalledVisits(target, c.startsAt(), c.occupiedUntil()).isEmpty()) {
                disposition = "BLOCKED";
                reason = "Bác sĩ nhận có lịch hẹn hoặc lượt khám trùng giờ.";
            } else if ("WAITING".equals(kind) && targetRoom == null) {
                disposition = "BLOCKED";
                reason = "Ca của bác sĩ nhận chưa có phòng để chuyển hàng chờ.";
            }
            items.add(new DutyTransferPreview.Item(c.appointmentId(), c.startsAt(), c.endsAt(), disposition, reason));
        }
        return new Plan(new DutyTransferPreview(List.copyOf(items),
                items.stream().noneMatch(i -> "BLOCKED".equals(i.disposition()))), existing, targetRoom);
    }

    public void transfer(Plan plan, UUID source, UUID target, UUID actor, String correlationId,
            Instant from, Instant to) {
        for (var item : plan.preview().items()) {
            if (!"TRANSFER".equals(item.disposition())) continue;
            var state = visits.inspect(item.appointmentId(), source);
            if ("WAITING".equals(state.disposition().name())) {
                visits.transferWaiting(item.appointmentId(), source, target, plan.targetRoomId());
            } else if (!"NO_VISIT".equals(state.disposition().name())) {
                throw new IllegalStateException("Visit state changed during duty transfer");
            }
            appointments.reassign(item.appointmentId(), source, target, actor, correlationId);
        }
        var format = java.time.format.DateTimeFormatter.ofPattern("HH:mm dd/MM/yyyy")
                .withZone(java.time.ZoneId.of("Asia/Ho_Chi_Minh"));
        String interval = format.format(from) + " – " + format.format(to);
        profiles.findByIdAndDoctorTrue(source).ifPresent(p -> notifications.publish(p.accountId(),
                new NotificationMessage("DOCTOR_DUTY_TRANSFERRED", "Khung trực đã được chuyển",
                        "Khung trực " + interval + " đã được chuyển cho bác sĩ thay.", null, null)));
        profiles.findByIdAndDoctorTrue(target).ifPresent(p -> notifications.publish(p.accountId(),
                new NotificationMessage("DOCTOR_DUTY_ASSIGNED", "Nhận khung trực thay",
                        "Bạn được phân công tiếp nhận khung trực " + interval + ".", null, null)));
    }

    private static DutyTransferPreview.Item blocked(Instant from, Instant to, String reason) {
        return new DutyTransferPreview.Item(null, from, to, "BLOCKED", reason);
    }
    private static boolean covers(Instant from, Instant to, Instant start, Instant end) {
        return !from.isAfter(start) && !to.isBefore(end);
    }
    private static boolean overlaps(Instant a, Instant b, Instant c, Instant d) {
        return a.isBefore(d) && c.isBefore(b);
    }
}
