package fu.fa26.sep490.g58.otcms_be.staff.service;

import fu.fa26.sep490.g58.otcms_be.staff.model.dto.request.StaffShiftRequest;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.response.StaffShiftResponse;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.response.StaffShiftStaffOption;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public interface StaffShiftAdminService {
    void restoreDutySlot(UUID shiftId);
    List<StaffShiftResponse> list(LocalDate from, LocalDate to, UUID staffId, String role, UUID roomId);
    List<StaffShiftResponse> listForAccount(LocalDate from, LocalDate to, UUID accountId, String role);
    List<StaffShiftStaffOption> staffOptions();
    List<UUID> findUnavailableStaffIds(Instant startsAt, Instant endsAt);
    StaffShiftResponse create(StaffShiftRequest request);
    StaffShiftResponse update(UUID id, StaffShiftRequest request);
    void delete(UUID id);
    void cancelDutySlot(UUID shiftId, Instant startsAt, Instant endsAt, AuthenticatedAccount actor,
            String correlationId);
    void reassignDutySlot(UUID shiftId, Instant startsAt, Instant endsAt, UUID targetStaffId,
            AuthenticatedAccount actor, String correlationId);
    fu.fa26.sep490.g58.otcms_be.staff.model.dto.response.DutyTransferPreview previewDutyTransfer(
            UUID shiftId, Instant startsAt, Instant endsAt, UUID targetStaffId, AuthenticatedAccount actor,
            String correlationId);
}
