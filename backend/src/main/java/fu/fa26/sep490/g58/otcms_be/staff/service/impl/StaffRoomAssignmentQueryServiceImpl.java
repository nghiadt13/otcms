package fu.fa26.sep490.g58.otcms_be.staff.service.impl;

import fu.fa26.sep490.g58.otcms_be.auth.model.entity.enums.AccountType;
import fu.fa26.sep490.g58.otcms_be.auth.service.StaffAccountDirectory;
import fu.fa26.sep490.g58.otcms_be.adminrequest.service.AdminRequestService;
import fu.fa26.sep490.g58.otcms_be.staff.repository.StaffRoomAssignmentRepository;
import fu.fa26.sep490.g58.otcms_be.staff.repository.DoctorWorkShiftRepository;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffRoomAssignmentQueryService;
import java.time.Instant;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class StaffRoomAssignmentQueryServiceImpl implements StaffRoomAssignmentQueryService {
    private final StaffAccountDirectory accounts;
    private final StaffRoomAssignmentRepository assignments;
    private final DoctorWorkShiftRepository workShifts;
    private final AdminRequestService requests;
    public StaffRoomAssignmentQueryServiceImpl(StaffAccountDirectory accounts, StaffRoomAssignmentRepository assignments,
            DoctorWorkShiftRepository workShifts, AdminRequestService requests) {
        this.accounts = accounts;
        this.assignments = assignments;
        this.workShifts = workShifts;
        this.requests = requests;
    }
    @Override
    public java.util.Set<UUID> roomsWithActiveImagingTechnician(java.util.Collection<UUID> roomIds, Instant at) {
        if (roomIds == null || roomIds.isEmpty() || at == null) return java.util.Set.of();
        return roomsStaffedBy(roomIds, at, AccountType.IMAGING_TECHNICIAN);
    }

    @Override
    public java.util.Set<UUID> roomsWithActiveLabTechnician(java.util.Collection<UUID> roomIds, Instant at) {
        if (roomIds == null || roomIds.isEmpty() || at == null) return java.util.Set.of();
        return roomsStaffedBy(roomIds, at, AccountType.LAB_TECHNICIAN);
    }

    private java.util.Set<UUID> roomsStaffedBy(java.util.Collection<UUID> roomIds, Instant at, AccountType role) {
        var rows = assignments.findCurrentAssignments(roomIds, at);
        if (rows.isEmpty()) return java.util.Set.of();
        var activeAccounts = accounts.activeStaff(rows.stream()
                        .map(StaffRoomAssignmentRepository.Assignment::accountId).distinct().toList())
                .stream().filter(account -> account.role() == role).map(StaffAccountDirectory.Entry::id)
                .collect(java.util.stream.Collectors.toSet());
        var assignedProfiles = rows.stream().filter(row -> activeAccounts.contains(row.accountId()))
                .map(StaffRoomAssignmentRepository.Assignment::staffProfileId).distinct().toList();
        var unavailable = requests.unavailableStaffProfileIdsAt(assignedProfiles, at);
        return rows.stream().filter(row -> activeAccounts.contains(row.accountId())
                        && !unavailable.contains(row.staffProfileId()))
                .map(StaffRoomAssignmentRepository.Assignment::roomId)
                .collect(java.util.stream.Collectors.toUnmodifiableSet());
    }

    @Override public boolean isImagingTechnicianAssigned(UUID accountId, UUID roomId, Instant at) {
        if (accountId == null || roomId == null || at == null) return false;
        var account = accounts.activeStaff(accountId);
        if (account.filter(a -> accountId.equals(a.id()) && a.role() == AccountType.IMAGING_TECHNICIAN).isEmpty()) return false;
        var profiles = workShifts.findActiveStaffProfileIds(accountId, roomId, at);
        return !profiles.isEmpty() && requests.unavailableStaffProfileIdsAt(profiles, at).isEmpty();
    }

    @Override public boolean isLabTechnicianAssigned(UUID accountId, UUID roomId, Instant at) {
        if (accountId == null || roomId == null || at == null) return false;
        var account = accounts.activeStaff(accountId);
        if (account.filter(a -> accountId.equals(a.id()) && a.role() == AccountType.LAB_TECHNICIAN).isEmpty()) return false;
        var profiles = workShifts.findActiveStaffProfileIds(accountId, roomId, at);
        return !profiles.isEmpty() && requests.unavailableStaffProfileIdsAt(profiles, at).isEmpty();
    }

    @Override public boolean hasActiveLabShift(UUID accountId, Instant at) {
        if (accountId == null || at == null) return false;
        if (accounts.activeStaff(accountId).filter(a -> a.role() == AccountType.LAB_TECHNICIAN).isEmpty()) return false;
        var profiles = workShifts.findActiveRoomStaffProfileIds(accountId, at);
        return !profiles.isEmpty() && requests.unavailableStaffProfileIdsAt(profiles, at).isEmpty();
    }
}
