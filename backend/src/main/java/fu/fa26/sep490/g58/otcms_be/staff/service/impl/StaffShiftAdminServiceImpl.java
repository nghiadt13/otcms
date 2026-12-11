package fu.fa26.sep490.g58.otcms_be.staff.service.impl;

import fu.fa26.sep490.g58.otcms_be.adminrequest.service.AdminRequestService;
import fu.fa26.sep490.g58.otcms_be.auth.service.StaffAccountDirectory;
import fu.fa26.sep490.g58.otcms_be.auth.validation.TextSafety;
import fu.fa26.sep490.g58.otcms_be.common.service.CoordinationGuardService;
import fu.fa26.sep490.g58.otcms_be.staff.exception.StaffProfileException;
import fu.fa26.sep490.g58.otcms_be.staff.exception.ShiftTemplateException;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.request.StaffShiftRequest;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.response.StaffShiftResponse;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.response.StaffShiftStaffOption;
import fu.fa26.sep490.g58.otcms_be.staff.repository.StaffShiftAdminRepository;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffShiftAdminService;
import fu.fa26.sep490.g58.otcms_be.staff.service.ShiftTemplateService;
import fu.fa26.sep490.g58.otcms_be.staff.service.ManageDoctorResourcesService;
import fu.fa26.sep490.g58.otcms_be.staff.model.entity.DoctorWorkShiftJpaEntity;
import fu.fa26.sep490.g58.otcms_be.visit.model.VisitRoom;
import fu.fa26.sep490.g58.otcms_be.visit.service.ManageVisitRoomService;
import java.time.Instant;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.annotation.Transactional;

@Service
public class StaffShiftAdminServiceImpl implements StaffShiftAdminService {
    private static final ZoneId CLINIC_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    // Shift rules (same as frontend shiftFieldRules.ts): 15-minute steps, 30 minutes to 12 hours, at most 365 days ahead.
    private static final long MAX_DAYS_AHEAD = 365;
    private static final long MIN_SHIFT_MINUTES = 30;
    private static final long MAX_SHIFT_MINUTES = 12 * 60;
    private final StaffShiftAdminRepository shifts;
    private final StaffAccountDirectory accounts;
    private final ManageVisitRoomService rooms;
    private final CoordinationGuardService guard;
    private final ShiftTemplateService templates;
    private final ManageDoctorResourcesService doctorResources;
    private final AdminRequestService adminRequests;

    @Autowired
    public StaffShiftAdminServiceImpl(StaffShiftAdminRepository shifts,
            StaffAccountDirectory accounts, ManageVisitRoomService rooms,
            CoordinationGuardService guard, ShiftTemplateService templates,
            ManageDoctorResourcesService doctorResources, AdminRequestService adminRequests) {
        this.shifts = shifts; this.accounts = accounts; this.rooms = rooms; this.guard = guard; this.templates = templates;
        this.doctorResources = doctorResources; this.adminRequests = adminRequests;
    }

    public StaffShiftAdminServiceImpl(StaffShiftAdminRepository shifts,
            StaffAccountDirectory accounts, ManageVisitRoomService rooms,
            CoordinationGuardService guard, ShiftTemplateService templates,
            ManageDoctorResourcesService doctorResources) {
        this(shifts, accounts, rooms, guard, templates, doctorResources, null);
    }

    public StaffShiftAdminServiceImpl(StaffShiftAdminRepository shifts,
            StaffAccountDirectory accounts, ManageVisitRoomService rooms,
            CoordinationGuardService guard, ShiftTemplateService templates) {
        this(shifts, accounts, rooms, guard, templates, null);
    }

    public StaffShiftAdminServiceImpl(StaffShiftAdminRepository shifts,
            StaffAccountDirectory accounts, ManageVisitRoomService rooms, CoordinationGuardService guard) {
        this(shifts, accounts, rooms, guard, null, null);
    }

    @Transactional(readOnly = true)
    @Override
    public List<StaffShiftResponse> list(LocalDate from, LocalDate to, UUID staffId, String role, UUID roomId) {
        validateRange(from, to);
        // The role filter goes to a native query parameter: refuse over-long text and U+0000 (PostgreSQL cannot compare it).
        if (role != null && (role.length() > 64 || TextSafety.hasNul(role))) throw invalid();
        Instant start = from.atStartOfDay(CLINIC_ZONE).toInstant();
        Instant end = to.plusDays(1).atStartOfDay(CLINIC_ZONE).toInstant();
        return shifts.findShifts(start, end, staffId, role, roomId).stream().map(this::response).toList();
    }

    @Transactional(readOnly = true)
    @Override
    public List<StaffShiftResponse> listForAccount(LocalDate from, LocalDate to, UUID accountId, String role) {
        validateRange(from, to);
        var profile = shifts.findActiveStaffOption(accountId).orElseThrow(this::missing);
        if (!profile.getAccountType().equals(role)) throw this.missing();
        return list(from, to, profile.getId(), role, null).stream()
                .filter(shift -> "ACTIVE".equals(shift.segmentStatus()))
                .toList();
    }

    @Transactional(readOnly = true)
    @Override
    public List<StaffShiftStaffOption> staffOptions() {
        return accounts.activeStaff().stream().map(account -> {
            var profile = shifts.findActiveStaffOption(account.id()).map(row -> new StaffShiftStaffOption(
                    row.getId().toString(), row.getDisplayName(), row.getAccountType().equals("DOCTOR")
                            ? "ORTHOPEDIC_DOCTOR" : row.getAccountType())).orElse(null);
            return profile;
        }).filter(option -> option != null).toList();
    }

    @Transactional(readOnly = true)
    @Override
    public List<UUID> findUnavailableStaffIds(Instant startsAt, Instant endsAt) {
        if (startsAt == null || endsAt == null || !startsAt.isBefore(endsAt)) throw invalid();
        if (adminRequests == null) return List.of();
        List<UUID> staffIds = staffOptions().stream().map(o -> UUID.fromString(o.staffId())).toList();
        if (staffIds.isEmpty()) return List.of();
        return adminRequests.activeShiftIntervals(staffIds, startsAt, endsAt).stream()
                .map(fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestInterval::staffProfileId)
                .distinct()
                .toList();
    }

    @Transactional
    @Override
    public StaffShiftResponse create(StaffShiftRequest request) {
        if (request != null && request.date() == null) throw invalid();
        validate(request, true, null);
        guard.acquire();
        ShiftTemplateService.AssignmentSnapshot template = resolveTemplate(request == null ? null : request.shiftTemplateId(), false);
        request = applyTemplate(request, template);
        validate(request, true, template);
        UUID id = UUID.randomUUID();
        Instant startsAt = template == null ? at(request.date(), request.startTime()) : template.startsAt(request.date(), CLINIC_ZONE);
        Instant endsAt = template == null ? at(request.date(), request.endTime()) : template.endsAt(request.date(), CLINIC_ZONE);
        ensureStaffAvailable(request.staffId(), startsAt, endsAt);
        ensureNoOverlap(request.staffId(), request.roomId(), startsAt, endsAt, null);
        shifts.save(new DoctorWorkShiftJpaEntity(id, request.staffId(), startsAt, endsAt, request.roomId(),
                template == null ? null : template.id(), template == null ? null : template.slotDurationMinutes(),
                template == null ? null : template.endBufferMinutes()));
        return one(id);
    }

    @Transactional
    @Override
    public StaffShiftResponse update(UUID id, StaffShiftRequest request) {
        if (request == null) throw invalid();
        guard.acquire();
        Existing existing = existing(id);
        if (!existing.startsAt().isAfter(Instant.now())) throw new StaffProfileException("STAFF_SHIFT_NOT_EDITABLE");
        boolean keepExistingTemplate = request.shiftTemplateId() != null
                && request.shiftTemplateId().equals(existing.shiftTemplateId());
        ShiftTemplateService.AssignmentSnapshot template = keepExistingTemplate
                ? null : resolveTemplate(request.shiftTemplateId(), false);
        UUID staffId = existing.staffId();
        if (request.staffId() != null && !request.staffId().equals(staffId)) throw invalid();
        request = applyTemplate(new StaffShiftRequest(staffId, request.roomId(), request.date(), request.startTime(),
                request.endTime(), request.shiftTemplateId()), template);
        validate(request, false, template);
        Instant startsAt = template == null ? at(request.date(), request.startTime()) : template.startsAt(request.date(), CLINIC_ZONE);
        Instant endsAt = template == null ? at(request.date(), request.endTime()) : template.endsAt(request.date(), CLINIC_ZONE);
        ensureStaffAvailable(staffId, startsAt, endsAt);
        ensureNoOverlap(staffId, request.roomId(), startsAt, endsAt, id);
        var shift = shifts.findNonDoctorShift(id).orElseThrow(this::missing);
        shift.updateInterval(startsAt, endsAt, request.roomId(),
                keepExistingTemplate ? existing.shiftTemplateId() : template == null ? null : template.id(),
                keepExistingTemplate ? existing.slotDurationMinutesSnapshot() : template == null ? null : template.slotDurationMinutes(),
                keepExistingTemplate ? existing.endBufferMinutesSnapshot() : template == null ? null : template.endBufferMinutes());
        shifts.save(shift);
        return one(id);
    }

    @Transactional
    @Override
    public void delete(UUID id) {
        Existing existing = existing(id);
        if (!existing.startsAt().isAfter(Instant.now())) throw new StaffProfileException("STAFF_SHIFT_NOT_EDITABLE");
        guard.acquire();
        shifts.delete(shifts.findNonDoctorShift(id).orElseThrow(this::missing));
    }

    @Transactional
    @Override
    public void restoreDutySlot(UUID shiftId) {
        guard.acquire();
        var shift = shifts.findById(shiftId).orElseThrow(this::missing);
        Instant now = Instant.now();
        if (!"CANCELLED".equals(shift.segmentStatus()) || !shift.endsAt().isAfter(now))
            throw new StaffProfileException("STAFF_SHIFT_NOT_EDITABLE");
        UUID accountId = shifts.findActiveStaffAccount(shift.doctorProfileId())
                .map(StaffShiftAdminRepository.StaffAccountRow::getAccountId).orElseThrow(this::missing);
        accounts.activeStaff(accountId).orElseThrow(() -> new StaffProfileException("STAFF_ACCOUNT_UNAVAILABLE"));
        if (shift.roomId() != null && !rooms.get(shift.roomId()).active()) throw invalid();
        Instant start = shift.startsAt().isBefore(now) ? now : shift.startsAt();
        ensureStaffAvailable(shift.doctorProfileId(), start, shift.endsAt());
        ensureNoOverlap(shift.doctorProfileId(), shift.roomId(), start, shift.endsAt(), shift.id());
        if (start.equals(shift.startsAt())) {
            shift.restore();
            shifts.saveAndFlush(shift);
        } else {
            var restored = shift.copySegment(UUID.randomUUID(), shift.doctorProfileId(), start, shift.endsAt(),
                    shift.slotCadenceAnchorAt());
            restored.restore();
            shift.updateInterval(shift.startsAt(), start, shift.roomId(), shift.shiftTemplateId(),
                    shift.slotDurationMinutesSnapshot(), shift.endBufferMinutesSnapshot());
            shifts.saveAndFlush(shift);
            shifts.saveAndFlush(restored);
        }
    }

    @Transactional
    @Override
    public void cancelDutySlot(UUID shiftId, Instant startsAt, Instant endsAt,
            fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount actor, String correlationId) {
        guard.acquire();
        var found = shifts.findNonDoctorShift(shiftId);
        if (found.isEmpty()) {
            if (doctorResources == null) throw missing();
            doctorResources.cancelDutySlot(shiftId == null ? null : ownerId(shiftId), shiftId,
                    startsAt, endsAt, actor, correlationId);
            return;
        }
        mutateNonDoctorSlot(shiftId, startsAt, endsAt, null);
    }

    @Transactional
    @Override
    public void reassignDutySlot(UUID shiftId, Instant startsAt, Instant endsAt, UUID targetStaffId,
            fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount actor, String correlationId) {
        guard.acquire();
        var found = shifts.findNonDoctorShift(shiftId);
        if (found.isEmpty()) {
            if (doctorResources == null) throw missing();
            doctorResources.reassignDutySlot(ownerId(shiftId), shiftId, startsAt, endsAt, targetStaffId, actor,
                    correlationId);
            return;
        }
        if (targetStaffId == null || targetStaffId.equals(found.get().doctorProfileId())) throw invalid();
        var accountId = shifts.findActiveStaffAccount(targetStaffId).map(
                StaffShiftAdminRepository.StaffAccountRow::getAccountId).orElseThrow(this::missing);
        var targetAccount = accounts.activeStaff(accountId)
                .orElseThrow(() -> new StaffProfileException("STAFF_ACCOUNT_UNAVAILABLE"));
        String sourceRole = shifts.findShiftRow(shiftId).map(StaffShiftAdminRepository.ShiftRow::getAccountType)
                .orElseThrow(this::missing);
        if (!sourceRole.equals(targetAccount.role().name())) throw invalid();
        mutateNonDoctorSlot(shiftId, startsAt, endsAt, targetStaffId);
    }

    @Transactional
    @Override
    public fu.fa26.sep490.g58.otcms_be.staff.model.dto.response.DutyTransferPreview previewDutyTransfer(
            UUID shiftId, Instant startsAt, Instant endsAt, UUID targetStaffId,
            fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount actor, String correlationId) {
        if (doctorResources == null || shifts.findNonDoctorShift(shiftId).isPresent()) throw invalid();
        return doctorResources.previewDutyTransfer(ownerId(shiftId), shiftId, startsAt, endsAt, targetStaffId,
                actor, correlationId);
    }

    private void mutateNonDoctorSlot(UUID shiftId, Instant startsAt, Instant endsAt,
            UUID targetStaffId) {
        guard.acquire();
        DoctorWorkShiftJpaEntity shift = shifts.findNonDoctorShift(shiftId).orElseThrow(this::missing);
        Instant effectiveStart = requireDutySlot(shift, startsAt, endsAt);
        List<IntervalPart> remaining = new java.util.ArrayList<>();
        if (shift.startsAt().isBefore(effectiveStart))
            remaining.add(new IntervalPart(shift.startsAt(), effectiveStart));
        if (endsAt.isBefore(shift.endsAt())) remaining.add(new IntervalPart(endsAt, shift.endsAt()));

        if (remaining.isEmpty()) {
            if (targetStaffId == null) {
                shift.cancel(effectiveStart);
                shifts.saveAndFlush(shift);
            } else {
                ensureStaffAvailable(targetStaffId, effectiveStart, endsAt);
                ensureNoOverlap(targetStaffId, shift.roomId(), effectiveStart, endsAt, shift.id());
                shift.reassignTo(targetStaffId);
                shifts.saveAndFlush(shift);
            }
            return;
        }

        Instant cadenceAnchor = shift.slotCadenceAnchorAt() == null ? shift.startsAt() : shift.slotCadenceAnchorAt();
        var cancelled = targetStaffId == null
                ? shift.copySegment(UUID.randomUUID(), shift.doctorProfileId(), effectiveStart, endsAt,
                        cadenceAnchor) : null;
        if (cancelled != null) cancelled.cancel(effectiveStart);
        IntervalPart first = remaining.get(0);
        shift.updateInterval(first.startsAt(), first.endsAt(), shift.roomId(), shift.shiftTemplateId(),
                shift.slotDurationMinutesSnapshot(), shift.endBufferMinutesSnapshot(), cadenceAnchor);
        shifts.saveAndFlush(shift);
        for (int i = 1; i < remaining.size(); i++) {
            IntervalPart part = remaining.get(i);
            var remainder = shift.copySegment(UUID.randomUUID(), shift.doctorProfileId(),
                    part.startsAt(), part.endsAt(), shift.slotCadenceAnchorAt());
            shifts.saveAndFlush(remainder);
        }
        if (cancelled != null) shifts.saveAndFlush(cancelled);
        if (targetStaffId != null) {
            ensureStaffAvailable(targetStaffId, effectiveStart, endsAt);
            ensureNoOverlap(targetStaffId, shift.roomId(), effectiveStart, endsAt, null);
            var reassigned = new DoctorWorkShiftJpaEntity(UUID.randomUUID(), targetStaffId, effectiveStart, endsAt,
                    shift.roomId());
            reassigned.markSubstitute();
            shifts.saveAndFlush(reassigned);
        }
    }

    private Instant requireDutySlot(DoctorWorkShiftJpaEntity shift, Instant startsAt, Instant endsAt) {
        Instant now = Instant.now();
        if (startsAt == null || endsAt == null || !endsAt.isAfter(now)
                || startsAt.isBefore(shift.startsAt()) || endsAt.isAfter(shift.endsAt()))
            throw new StaffProfileException("STAFF_SHIFT_NOT_EDITABLE");
        Duration offset = Duration.between(shift.startsAt(), startsAt);
        Instant expectedEnd = startsAt.plus(Duration.ofHours(1));
        if (expectedEnd.isAfter(shift.endsAt())) expectedEnd = shift.endsAt();
        if (offset.isNegative() || !offset.minusHours(offset.toHours()).isZero() || !expectedEnd.equals(endsAt)) throw invalid();
        return startsAt.isBefore(now) ? now : startsAt;
    }

    private UUID ownerId(UUID shiftId) {
        return shifts.findById(shiftId).map(DoctorWorkShiftJpaEntity::doctorProfileId).orElseThrow(this::missing);
    }

    private record IntervalPart(Instant startsAt, Instant endsAt) { }

    private void validate(StaffShiftRequest r, boolean needsStaff, ShiftTemplateService.AssignmentSnapshot template) {
        boolean templateSelected = r != null && r.shiftTemplateId() != null;
        if (r == null || (needsStaff && r.staffId() == null) || r.roomId() == null || r.date() == null
                || r.startTime() == null || r.endTime() == null
                || r.date().isBefore(LocalDate.now(CLINIC_ZONE))
                || r.date().isAfter(LocalDate.now(CLINIC_ZONE).plusDays(MAX_DAYS_AHEAD))
                || (!templateSelected && (!r.startTime().isBefore(r.endTime())
                        || !onQuarterHour(r.startTime()) || !onQuarterHour(r.endTime())))) throw invalid();
        // The pre-resolution create validation has the selected template ID but not its end-day offset yet.
        // Validate duration after resolving the template, when its actual start/end instants are available.
        long minutes;
        if (template != null) {
            minutes = java.time.Duration.between(template.startsAt(r.date(), CLINIC_ZONE),
                    template.endsAt(r.date(), CLINIC_ZONE)).toMinutes();
        } else if (!templateSelected) {
            minutes = java.time.Duration.between(r.startTime(), r.endTime()).toMinutes();
        } else {
            minutes = -1;
        }
        if (minutes != -1 && (minutes < MIN_SHIFT_MINUTES || minutes > MAX_SHIFT_MINUTES)) throw invalid();
        if (r.staffId() != null) {
            UUID accountId = shifts.findActiveStaffAccount(r.staffId()).map(
                    StaffShiftAdminRepository.StaffAccountRow::getAccountId).orElseThrow(this::missing);
            var account = accounts.activeStaff(accountId).orElseThrow(() -> new StaffProfileException("STAFF_ACCOUNT_UNAVAILABLE"));
            if (account.role().name().equals("DOCTOR")) throw invalid();
            String expectedRoomType = switch (account.role().name()) {
                case "RECEPTIONIST" -> "RECEPTION";
                case "LAB_TECHNICIAN" -> "LABORATORY";
                case "IMAGING_TECHNICIAN" -> "IMAGING";
                default -> throw invalid();
            };
            VisitRoom room = rooms.get(r.roomId());
            if (!room.active() || !expectedRoomType.equals(room.type())) throw invalid();
        } else if (!rooms.get(r.roomId()).active()) {
            throw invalid();
        }
    }

    private void ensureStaffAvailable(UUID staffId, Instant start, Instant end) {
        if (adminRequests != null && !adminRequests.activeShiftIntervals(List.of(staffId), start, end).isEmpty()) {
            throw new StaffProfileException("STAFF_SHIFT_UNAVAILABLE",
                    "Nhân viên đã được duyệt báo nghỉ/báo bận trong khoảng thời gian này. Vui lòng chọn nhân viên khác hoặc thời gian khác.");
        }
    }

    private void ensureNoOverlap(UUID staffId, UUID roomId, Instant start, Instant end, UUID ignoreId) {
        if (shifts.existsOverlappingShift(staffId, roomId, start, end, ignoreId))
            throw new StaffProfileException("STAFF_SHIFT_CONFLICT",
                    "Nhân viên hoặc phòng đã có ca làm việc trùng trong khoảng thời gian này. Vui lòng chọn giờ hoặc phòng khác.");
    }

    private StaffShiftResponse one(UUID id) {
        return shifts.findShiftRow(id).map(this::response).orElseThrow(this::missing);
    }

    private Existing existing(UUID id) {
        var found = shifts.findNonDoctorShift(id).orElseThrow(this::missing);
        return new Existing(found.doctorProfileId(), found.startsAt(), found.shiftTemplateId(),
                found.slotDurationMinutesSnapshot(), found.endBufferMinutesSnapshot());
    }

    private StaffShiftResponse response(StaffShiftAdminRepository.ShiftRow row) {
        Instant start = row.getStartsAt();
        Instant end = row.getEndsAt();
        String dbRole = row.getAccountType();
        String role = dbRole.equals("DOCTOR") ? "ORTHOPEDIC_DOCTOR" : dbRole;
        List<String> actions = !"CANCELLED".equals(row.getSegmentStatus())
                && start.atZone(CLINIC_ZONE).isAfter(Instant.now().atZone(CLINIC_ZONE))
                ? List.of("edit", "delete") : List.of("view");
        return new StaffShiftResponse(row.getId().toString(), start.atZone(CLINIC_ZONE).toLocalDate().toString(),
                start.atZone(CLINIC_ZONE).toLocalTime().toString().substring(0,5),
                end.atZone(CLINIC_ZONE).toLocalTime().toString().substring(0,5),
                row.getStaffProfileId().toString(), row.getDisplayName(), role,
                row.getRoomId().toString(), row.getDisplayLabel(), row.getRoomType(), actions,
                row.getShiftTemplateId() == null ? null : row.getShiftTemplateId().toString(),
                Boolean.TRUE.equals(row.getIsSubstitute()),
                row.getOriginShiftId() == null ? row.getId().toString() : row.getOriginShiftId().toString(),
                row.getSegmentStatus() == null ? "ACTIVE" : row.getSegmentStatus(), start, end);
    }

    private ShiftTemplateService.AssignmentSnapshot resolveTemplate(UUID templateId, boolean includeInactive) {
        if (templateId == null) return null;
        if (templates == null) throw new ShiftTemplateException(ShiftTemplateException.Reason.NOT_FOUND);
        return templates.findForAssignment(templateId, includeInactive)
                .orElseThrow(() -> new ShiftTemplateException(ShiftTemplateException.Reason.NOT_FOUND));
    }

    private StaffShiftRequest applyTemplate(StaffShiftRequest request,
            ShiftTemplateService.AssignmentSnapshot template) {
        if (request == null || template == null) return request;
        return new StaffShiftRequest(request.staffId(), request.roomId(), request.date(),
                template.startsAtLocal(), template.endsAtLocal(), request.shiftTemplateId());
    }

    private static boolean onQuarterHour(LocalTime time) {
        return time.getMinute() % 15 == 0 && time.getSecond() == 0 && time.getNano() == 0;
    }
    private Instant at(LocalDate date, LocalTime time) { return date.atTime(time).atZone(CLINIC_ZONE).toInstant(); }
    private void validateRange(LocalDate from, LocalDate to) {
        // Years outside 2000..2200 are rejected first: they would overflow plusDays or the timestamp query parameters.
        if (from == null || to == null || from.getYear() < 2000 || to.getYear() > 2200
                || from.isAfter(to) || to.isAfter(from.plusDays(89))) throw invalid();
    }
    private StaffProfileException invalid() { return new StaffProfileException("STAFF_SHIFT_REQUEST_INVALID"); }
    private StaffProfileException missing() { return new StaffProfileException("STAFF_PROFILE_NOT_FOUND"); }
    private record Existing(UUID staffId, Instant startsAt, UUID shiftTemplateId,
            Integer slotDurationMinutesSnapshot, Integer endBufferMinutesSnapshot) { }
}
