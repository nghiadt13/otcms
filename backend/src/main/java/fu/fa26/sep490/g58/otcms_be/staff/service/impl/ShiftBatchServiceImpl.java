package fu.fa26.sep490.g58.otcms_be.staff.service.impl;

import fu.fa26.sep490.g58.otcms_be.auth.model.entity.enums.AccountType;
import fu.fa26.sep490.g58.otcms_be.auth.service.StaffAccountDirectory;
import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.common.service.CoordinationGuardService;
import fu.fa26.sep490.g58.otcms_be.staff.exception.DoctorProfileException;
import fu.fa26.sep490.g58.otcms_be.staff.exception.ShiftTemplateException;
import fu.fa26.sep490.g58.otcms_be.staff.exception.StaffProfileException;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.ShiftBatchDtos;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.request.StaffShiftRequest;
import fu.fa26.sep490.g58.otcms_be.staff.repository.StaffShiftAdminRepository;
import fu.fa26.sep490.g58.otcms_be.staff.service.ManageDoctorResourcesService;
import fu.fa26.sep490.g58.otcms_be.staff.service.ShiftBatchService;
import fu.fa26.sep490.g58.otcms_be.staff.service.ShiftTemplateService;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffShiftAdminService;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.time.DayOfWeek;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ShiftBatchServiceImpl implements ShiftBatchService {
    private static final ZoneId CLINIC_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final int MAX_ITEMS = 200;

    private final StaffShiftAdminRepository shifts;
    private final StaffAccountDirectory accounts;
    private final StaffShiftAdminService staffShifts;
    private final ManageDoctorResourcesService doctorShifts;
    private final ShiftTemplateService templates;
    private final CoordinationGuardService guard;

    public ShiftBatchServiceImpl(StaffShiftAdminRepository shifts, StaffAccountDirectory accounts,
            StaffShiftAdminService staffShifts, ManageDoctorResourcesService doctorShifts,
            ShiftTemplateService templates, CoordinationGuardService guard) {
        this.shifts = shifts;
        this.accounts = accounts;
        this.staffShifts = staffShifts;
        this.doctorShifts = doctorShifts;
        this.templates = templates;
        this.guard = guard;
    }

    @Override
    @Transactional
    public ShiftBatchDtos.Response create(ShiftBatchDtos.CreateRequest request, AuthenticatedAccount actor,
            String correlationId) {
        requireAdmin(actor);
        List<ShiftBatchDtos.AssignmentRequest> items = request == null ? null : request.items();
        if (items == null || items.isEmpty() || items.size() > MAX_ITEMS) throw invalid();
        LocalDate firstDate = items.stream().map(ShiftBatchDtos.AssignmentRequest::date)
                .filter(java.util.Objects::nonNull).min(LocalDate::compareTo).orElseThrow(this::invalid);
        LocalDate lastDate = items.stream().map(ShiftBatchDtos.AssignmentRequest::date)
                .filter(java.util.Objects::nonNull).max(LocalDate::compareTo).orElseThrow(this::invalid);
        if (ChronoUnit.DAYS.between(firstDate, lastDate) > 6) throw invalid();

        guard.acquire();
        List<ResolvedAssignment> resolved = new ArrayList<>(items.size());
        for (int index = 0; index < items.size(); index++) resolved.add(resolve(index, items.get(index)));
        return createResolved(resolved, actor, correlationId);
    }

    @Override
    @Transactional
    public ShiftBatchDtos.Response copyWeek(ShiftBatchDtos.CopyWeekRequest request, AuthenticatedAccount actor,
            String correlationId) {
        requireAdmin(actor);
        if (request == null || request.sourceWeekStart() == null || request.targetWeekStart() == null
                || request.sourceWeekStart().getDayOfWeek() != DayOfWeek.MONDAY
                || request.targetWeekStart().getDayOfWeek() != DayOfWeek.MONDAY) throw invalid();
        guard.acquire();
        LocalDate sourceEnd = request.sourceWeekStart().plusDays(7);
        Instant from = request.sourceWeekStart().atStartOfDay(CLINIC_ZONE).toInstant();
        Instant until = sourceEnd.atStartOfDay(CLINIC_ZONE).toInstant();
        List<StaffShiftAdminRepository.ShiftRow> source = shifts.findSchedulingShiftsStartingBetween(from, until);
        if (source.size() > MAX_ITEMS) throw invalid();

        List<ShiftBatchDtos.AssignmentRequest> assignments = source.stream().map(row -> {
            LocalDate sourceDate = row.getStartsAt().atZone(CLINIC_ZONE).toLocalDate();
            long dayOffset = ChronoUnit.DAYS.between(request.sourceWeekStart(), sourceDate);
            LocalTime start = row.getStartsAt().atZone(CLINIC_ZONE).toLocalTime();
            LocalTime end = row.getEndsAt().atZone(CLINIC_ZONE).toLocalTime();
            int endDayOffset = Math.toIntExact(ChronoUnit.DAYS.between(sourceDate,
                    row.getEndsAt().atZone(CLINIC_ZONE).toLocalDate()));
            if (endDayOffset < 0 || endDayOffset > 1
                    || (row.getShiftTemplateId() == null && endDayOffset == 1
                            && !"DOCTOR".equals(row.getAccountType()))) throw invalid();
            // A split interval must not be expanded back to the template's full hours.
            UUID templateId = Boolean.TRUE.equals(row.getIsSegmented()) ? null : row.getShiftTemplateId();
            return new ShiftBatchDtos.AssignmentRequest(row.getStaffProfileId(), row.getRoomId(),
                    request.targetWeekStart().plusDays(dayOffset), start, end, templateId, endDayOffset);
        }).toList();
        LocalDate earliestAllowed = LocalDate.now(CLINIC_ZONE);
        LocalDate latestAllowed = earliestAllowed.plusDays(365);
        if (assignments.stream().anyMatch(item -> item.date().isBefore(earliestAllowed)
                || item.date().isAfter(latestAllowed))) throw invalid();
        List<ResolvedAssignment> resolved = new ArrayList<>(assignments.size());
        for (int index = 0; index < assignments.size(); index++) resolved.add(resolve(index, assignments.get(index)));
        return createResolved(resolved, actor, correlationId);
    }

    private ShiftBatchDtos.Response createResolved(List<ResolvedAssignment> assignments, AuthenticatedAccount actor,
            String correlationId) {
        if (assignments.isEmpty()) return new ShiftBatchDtos.Response(List.of(), 0, 0);
        Instant from = assignments.stream().map(ResolvedAssignment::startsAt).min(Instant::compareTo).orElseThrow();
        Instant until = assignments.stream().map(ResolvedAssignment::endsAt).max(Instant::compareTo).orElseThrow();
        Map<ShiftKey, UUID> existing = new HashMap<>();
        for (StaffShiftAdminRepository.ShiftRow row : shifts.findSchedulingShiftsOverlapping(from, until)) {
            existing.put(key(row.getStaffProfileId(), row.getRoomId(), row.getStartsAt(), row.getEndsAt(),
                    row.getShiftTemplateId()), row.getId());
        }

        Map<ShiftKey, UUID> createdInRequest = new HashMap<>();
        List<ShiftBatchDtos.ItemResult> results = new ArrayList<>(assignments.size());
        int createdCount = 0;
        int duplicateCount = 0;
        for (ResolvedAssignment assignment : assignments) {
            ShiftKey key = key(assignment.request().staffId(), assignment.request().roomId(), assignment.startsAt(),
                    assignment.endsAt(), assignment.request().shiftTemplateId());
            UUID existingId = existing.get(key);
            UUID repeatedId = createdInRequest.get(key);
            if (existingId != null || repeatedId != null) {
                results.add(new ShiftBatchDtos.ItemResult(assignment.index(), assignment.request().staffId(),
                        assignment.request().date(), existingId != null ? existingId : repeatedId,
                        ShiftBatchDtos.Outcome.DUPLICATE));
                duplicateCount++;
                continue;
            }

            UUID shiftId = createOne(assignment, actor, correlationId);
            createdInRequest.put(key, shiftId);
            results.add(new ShiftBatchDtos.ItemResult(assignment.index(), assignment.request().staffId(),
                    assignment.request().date(), shiftId, ShiftBatchDtos.Outcome.CREATED));
            createdCount++;
        }
        return new ShiftBatchDtos.Response(results, createdCount, duplicateCount);
    }

    private ResolvedAssignment resolve(int index, ShiftBatchDtos.AssignmentRequest request) {
        if (request == null || request.staffId() == null || request.date() == null) throw invalid();
        var accountId = shifts.findActiveStaffAccount(request.staffId())
                .map(StaffShiftAdminRepository.StaffAccountRow::getAccountId).orElseThrow(this::notFound);
        var account = accounts.activeStaff(accountId).orElseThrow(() -> new StaffProfileException("STAFF_ACCOUNT_UNAVAILABLE"));
        Instant startsAt;
        Instant endsAt;
        LocalTime startTime = request.startTime();
        LocalTime endTime = request.endTime();
        if (request.shiftTemplateId() != null) {
            ShiftTemplateService.AssignmentSnapshot template = templates.findForAssignment(request.shiftTemplateId(), false)
                    .orElseThrow(() -> new ShiftTemplateException(ShiftTemplateException.Reason.NOT_FOUND));
            startsAt = template.startsAt(request.date(), CLINIC_ZONE);
            endsAt = template.endsAt(request.date(), CLINIC_ZONE);
            startTime = template.startsAtLocal();
            endTime = template.endsAtLocal();
        } else {
            int endDayOffset = request.endDayOffset() == null ? 0 : request.endDayOffset();
            if (startTime == null || endTime == null || endDayOffset < 0 || endDayOffset > 1
                    || (endDayOffset == 0 && !startTime.isBefore(endTime))) throw invalid();
            if (endDayOffset == 1 && account.role() != AccountType.DOCTOR) throw invalid();
            startsAt = request.date().atTime(startTime).atZone(CLINIC_ZONE).toInstant();
            endsAt = request.date().plusDays(endDayOffset).atTime(endTime).atZone(CLINIC_ZONE).toInstant();
        }
        if (!startsAt.isBefore(endsAt)) throw invalid();
        return new ResolvedAssignment(index, request, account.role(), startsAt, endsAt, startTime, endTime);
    }

    private UUID createOne(ResolvedAssignment assignment, AuthenticatedAccount actor, String correlationId) {
        ShiftBatchDtos.AssignmentRequest request = assignment.request();
        if (assignment.role() == AccountType.DOCTOR) {
            return doctorShifts.createShift(request.staffId(), assignment.startsAt(), assignment.endsAt(),
                    request.roomId(), request.shiftTemplateId(), actor, correlationId).getId();
        }
        var created = staffShifts.create(new StaffShiftRequest(request.staffId(), request.roomId(), request.date(),
                assignment.startTime(), assignment.endTime(), request.shiftTemplateId()));
        return UUID.fromString(created.id());
    }

    private ShiftKey key(UUID staffId, UUID roomId, Instant start, Instant end, UUID templateId) {
        return new ShiftKey(staffId, roomId, start, end, templateId);
    }

    private void requireAdmin(AuthenticatedAccount actor) {
        if (actor == null || actor.accountRole() != AccountRole.ADMIN) throw new DoctorProfileException("ACCESS_DENIED");
    }

    private StaffProfileException invalid() { return new StaffProfileException("STAFF_SHIFT_REQUEST_INVALID"); }
    private StaffProfileException notFound() { return new StaffProfileException("STAFF_PROFILE_NOT_FOUND"); }

    private record ResolvedAssignment(int index, ShiftBatchDtos.AssignmentRequest request, AccountType role,
            Instant startsAt, Instant endsAt, LocalTime startTime, LocalTime endTime) { }

    private record ShiftKey(UUID staffId, UUID roomId, Instant startsAt, Instant endsAt, UUID templateId) { }
}
