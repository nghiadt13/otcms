package fu.fa26.sep490.g58.otcms_be.staff.controller;

import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.common.web.CorrelationIdFilter;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.request.ShiftDutySlotRequest;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.ShiftBatchDtos;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.request.StaffShiftRequest;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.response.StaffShiftResponse;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.response.StaffShiftStaffOption;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffShiftAdminService;
import fu.fa26.sep490.g58.otcms_be.staff.service.ShiftBatchService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@PreAuthorize("hasAuthority('ROLE_ADMIN')")
public class StaffShiftAdminController {
    private final StaffShiftAdminService shifts;
    private final ShiftBatchService batchShifts;
    public StaffShiftAdminController(StaffShiftAdminService shifts, ShiftBatchService batchShifts) {
        this.shifts = shifts;
        this.batchShifts = batchShifts;
    }

    @GetMapping("/api/v1/admin/staff-shifts")
    public ShiftItems list(@RequestParam LocalDate from, @RequestParam LocalDate to,
            @RequestParam(required = false) UUID staffId, @RequestParam(required = false) String role,
            @RequestParam(required = false) UUID roomId) {
        return new ShiftItems(shifts.list(from, to, staffId, role, roomId));
    }

    @GetMapping("/api/v1/admin/staff-shifts/staff-options")
    public StaffOptions staffOptions() { return new StaffOptions(shifts.staffOptions()); }

    @GetMapping("/api/v1/admin/staff-shifts/unavailable-staff")
    public UnavailableStaffItems unavailableStaff(@RequestParam Instant startsAt, @RequestParam Instant endsAt) {
        return new UnavailableStaffItems(shifts.findUnavailableStaffIds(startsAt, endsAt).stream()
                .map(UUID::toString).toList());
    }

    @PostMapping("/api/v1/admin/staff-shifts")
    @ResponseStatus(HttpStatus.CREATED)
    public StaffShiftResponse create(@Valid @RequestBody StaffShiftRequest request) { return shifts.create(request); }

    @PostMapping("/api/v1/admin/staff-shifts/bulk")
    public ShiftBatchDtos.Response createBulk(@Valid @RequestBody ShiftBatchDtos.CreateRequest request,
            @AuthenticationPrincipal AuthenticatedAccount actor, HttpServletRequest http) {
        return batchShifts.create(request, actor, CorrelationIdFilter.current(http));
    }

    @PostMapping("/api/v1/admin/staff-shifts/copy-week")
    public ShiftBatchDtos.Response copyWeek(@Valid @RequestBody ShiftBatchDtos.CopyWeekRequest request,
            @AuthenticationPrincipal AuthenticatedAccount actor, HttpServletRequest http) {
        return batchShifts.copyWeek(request, actor, CorrelationIdFilter.current(http));
    }

    @PutMapping("/api/v1/admin/staff-shifts/{id}")
    public StaffShiftResponse update(@PathVariable UUID id, @Valid @RequestBody StaffShiftRequest request) {
        return shifts.update(id, request);
    }

    @DeleteMapping("/api/v1/admin/staff-shifts/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable UUID id) { shifts.delete(id); }

    @PostMapping("/api/v1/admin/staff-shifts/{id}/slots/cancel")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancelSlot(@PathVariable UUID id, @Valid @RequestBody ShiftDutySlotRequest request,
            @AuthenticationPrincipal AuthenticatedAccount actor, HttpServletRequest http) {
        shifts.cancelDutySlot(id, request.startsAt(), request.endsAt(), actor,
                CorrelationIdFilter.current(http));
    }

    @PostMapping("/api/v1/admin/staff-shifts/{id}/slots/restore")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void restoreSlot(@PathVariable UUID id) { shifts.restoreDutySlot(id); }

    @PostMapping("/api/v1/admin/staff-shifts/{id}/slots/reassign")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void reassignSlot(@PathVariable UUID id, @Valid @RequestBody ShiftDutySlotRequest request,
            @AuthenticationPrincipal AuthenticatedAccount actor, HttpServletRequest http) {
        shifts.reassignDutySlot(id, request.startsAt(), request.endsAt(), request.targetStaffId(), actor,
                CorrelationIdFilter.current(http));
    }

    @PostMapping("/api/v1/admin/staff-shifts/{id}/slots/reassign-preview")
    public fu.fa26.sep490.g58.otcms_be.staff.model.dto.response.DutyTransferPreview previewReassignment(
            @PathVariable UUID id, @Valid @RequestBody ShiftDutySlotRequest request,
            @AuthenticationPrincipal AuthenticatedAccount actor, HttpServletRequest http) {
        return shifts.previewDutyTransfer(id, request.startsAt(), request.endsAt(), request.targetStaffId(), actor,
                CorrelationIdFilter.current(http));
    }

    public record ShiftItems(List<StaffShiftResponse> items) { }
    public record StaffOptions(List<StaffShiftStaffOption> items) { }
    public record UnavailableStaffItems(List<String> staffIds) { }
}
