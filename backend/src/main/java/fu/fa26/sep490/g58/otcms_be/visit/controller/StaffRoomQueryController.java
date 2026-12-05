package fu.fa26.sep490.g58.otcms_be.visit.controller;

import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.visit.mapper.VisitRoomMapper;
import fu.fa26.sep490.g58.otcms_be.visit.model.VisitRoom;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.response.VisitRoomResponse;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.response.VisitRoomsResponse;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.response.RoomOccupancyResponse;
import fu.fa26.sep490.g58.otcms_be.visit.service.RoomOccupancyQueryService;
import fu.fa26.sep490.g58.otcms_be.visit.service.StaffRoomScopeService;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffRoomAssignmentQueryService;
import io.swagger.v3.oas.annotations.Operation;
import java.time.Clock;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class StaffRoomQueryController {
    private final StaffRoomScopeService rooms;
    private final RoomOccupancyQueryService occupancy;
    private final StaffRoomAssignmentQueryService roomStaff;
    private final Clock clock;

    public StaffRoomQueryController(StaffRoomScopeService rooms, RoomOccupancyQueryService occupancy,
            StaffRoomAssignmentQueryService roomStaff, Clock clock) {
        this.rooms = rooms;
        this.occupancy = occupancy;
        this.roomStaff = roomStaff;
        this.clock = clock;
    }

    @GetMapping("/api/v1/staff/rooms")
    @PreAuthorize("hasAnyAuthority('ROLE_RECEPTIONIST', 'ROLE_DOCTOR', 'ROLE_ADMIN', 'ROLE_OWNER', 'ROLE_LAB_TECHNICIAN', 'ROLE_IMAGING_TECHNICIAN')")
    @Operation(summary = "Read the rooms relevant to the signed-in staff member (UC-64)",
            description = "Admin/owner: all rooms. Receptionist: active rooms. Doctor: rooms of today's shifts and of the "
                    + "service orders of own open visits. Imaging technician: assigned rooms. Ordered by roomCode then id.")
    public ResponseEntity<VisitRoomsResponse> list(
            @AuthenticationPrincipal AuthenticatedAccount actor,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String type,
            @RequestParam(required = false) Boolean active,
            @RequestParam(defaultValue = "false") boolean excludeReception,
            @PageableDefault(size = 6) Pageable pageable) {
        var result = rooms.listVisible(actor, search, type, active, excludeReception, pageable);
        var page = result.page();
        Map<UUID, List<VisitRoomResponse.ResponsibleStaff>> responsibleStaff = toResponseStaff(roomStaff
                .currentResponsibleStaff(page.getContent().stream().map(VisitRoom::id).toList(), clock.instant()));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(VisitRoomMapper.toPageResponse(page, result.availableTypes(), responsibleStaff));
    }

    @GetMapping("/api/v1/staff/rooms/{roomId}")
    @PreAuthorize("hasAnyAuthority('ROLE_RECEPTIONIST', 'ROLE_DOCTOR', 'ROLE_ADMIN', 'ROLE_OWNER', 'ROLE_LAB_TECHNICIAN', 'ROLE_IMAGING_TECHNICIAN')")
    @Operation(summary = "Read one room inside the signed-in staff member's scope (UC-64); MSG-50 when unavailable or out of scope")
    public ResponseEntity<VisitRoomResponse> get(@PathVariable UUID roomId, @AuthenticationPrincipal AuthenticatedAccount actor) {
        var room = rooms.getVisible(actor, roomId);
        var responsibleStaff = toResponseStaff(roomStaff.currentResponsibleStaff(List.of(roomId), clock.instant()))
                .getOrDefault(roomId, List.of());
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(VisitRoomMapper.toResponse(room, responsibleStaff));
    }

    @GetMapping("/api/v1/staff/rooms/{roomId}/occupants")
    @PreAuthorize("hasAuthority('ROLE_RECEPTIONIST')")
    @Operation(summary = "Read patients currently being served in a room (receptionist only)")
    public ResponseEntity<RoomOccupancyResponse> occupants(@PathVariable UUID roomId,
            @AuthenticationPrincipal AuthenticatedAccount actor) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(VisitRoomMapper.toOccupancyResponse(roomId, occupancy.current(roomId, actor)));
    }

    private static Map<UUID, List<VisitRoomResponse.ResponsibleStaff>> toResponseStaff(
            Map<UUID, List<StaffRoomAssignmentQueryService.ResponsibleStaff>> staffByRoom) {
        return staffByRoom.entrySet().stream().collect(java.util.stream.Collectors.toUnmodifiableMap(
                Map.Entry::getKey,
                entry -> entry.getValue().stream()
                        .map(staff -> new VisitRoomResponse.ResponsibleStaff(staff.fullName(), staff.role()))
                        .toList()));
    }
}
