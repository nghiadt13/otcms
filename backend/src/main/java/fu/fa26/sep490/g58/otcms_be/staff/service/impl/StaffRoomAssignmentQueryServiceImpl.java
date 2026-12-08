package fu.fa26.sep490.g58.otcms_be.staff.service.impl;

import fu.fa26.sep490.g58.otcms_be.auth.model.entity.enums.AccountType;
import fu.fa26.sep490.g58.otcms_be.auth.service.StaffAccountDirectory;
import fu.fa26.sep490.g58.otcms_be.adminrequest.service.AdminRequestService;
import fu.fa26.sep490.g58.otcms_be.staff.repository.StaffRoomAssignment;
import fu.fa26.sep490.g58.otcms_be.staff.repository.StaffRoomAssignmentRepository;
import fu.fa26.sep490.g58.otcms_be.staff.repository.DoctorWorkShiftRepository;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffRoomAssignmentQueryService;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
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
    public Map<UUID, List<ResponsibleStaff>> currentResponsibleStaff(Collection<UUID> roomIds, Instant at) {
        if (roomIds == null || roomIds.isEmpty() || at == null) return Map.of();
        var rows = assignments.findCurrentRoomStaff(roomIds, at);
        if (rows.isEmpty()) return Map.of();

        Map<UUID, StaffAccountDirectory.Entry> activeAccounts = accounts.activeStaff(rows.stream()
                        .map(StaffRoomAssignment::accountId).distinct().toList()).stream()
                .collect(Collectors.toMap(StaffAccountDirectory.Entry::id, entry -> entry));
        List<StaffRoomAssignment> activeRows = rows.stream()
                .filter(row -> activeAccounts.containsKey(row.accountId())).toList();
        if (activeRows.isEmpty()) return Map.of();

        Set<UUID> unavailable = requests.unavailableStaffProfileIdsAt(
                activeRows.stream().map(StaffRoomAssignment::staffProfileId).distinct().toList(), at);
        Map<UUID, List<ResponsibleStaff>> byRoom = new LinkedHashMap<>();
        for (StaffRoomAssignment row : activeRows) {
            StaffAccountDirectory.Entry account = activeAccounts.get(row.accountId());
            if (unavailable.contains(row.staffProfileId()) || account.role() == null) continue;
            byRoom.computeIfAbsent(row.roomId(), ignored -> new ArrayList<>())
                    .add(new ResponsibleStaff(row.displayName(), account.role().name()));
        }
        byRoom.replaceAll((roomId, staff) -> List.copyOf(staff));
        return Map.copyOf(byRoom);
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
        return hasActiveRoomShift(accountId, AccountType.LAB_TECHNICIAN, at);
    }

    @Override public boolean hasActiveReceptionShift(UUID accountId, Instant at) {
        return hasActiveRoomShift(accountId, AccountType.RECEPTIONIST, at);
    }

    private boolean hasActiveRoomShift(UUID accountId, AccountType expectedRole, Instant at) {
        if (accountId == null || at == null) return false;
        if (accounts.activeStaff(accountId).filter(a -> a.role() == expectedRole).isEmpty()) return false;
        var profiles = workShifts.findActiveRoomStaffProfileIds(accountId, at);
        return !profiles.isEmpty() && requests.unavailableStaffProfileIdsAt(profiles, at).isEmpty();
    }

    @Override
    public Set<UUID> assignedRoomIdsInWindow(UUID accountId, Instant from, Instant to) {
        if (accountId == null || from == null || to == null) return Set.of();
        return Set.copyOf(assignments.findAssignedRoomIdsInWindow(accountId, from, to));
    }
}
