package fu.fa26.sep490.g58.otcms_be.visit.mapper;

import fu.fa26.sep490.g58.otcms_be.visit.model.VisitRoom;
import fu.fa26.sep490.g58.otcms_be.visit.model.RoomOccupancy;
import fu.fa26.sep490.g58.otcms_be.visit.model.entity.VisitRoomJpaEntity;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.response.RoomOccupancyResponse;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.response.VisitRoomResponse;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.response.VisitRoomsResponse;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.response.VisitRoomResponse.ResponsibleStaff;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.data.domain.Page;

public final class VisitRoomMapper {
    private VisitRoomMapper() { }

    public static VisitRoomResponse toResponse(VisitRoom room) {
        return toResponse(room, List.of());
    }

    public static VisitRoomResponse toResponse(VisitRoom room, List<ResponsibleStaff> responsibleStaff) {
        return new VisitRoomResponse(room.id(), room.roomCode(), room.displayLabel(), room.type(),
                room.description(), room.capabilities(), room.supportedServiceIds(),
                room.active(), room.createdAt(), room.updatedAt(), responsibleStaff);
    }

    public static VisitRoom toModel(VisitRoomJpaEntity room) {
        return new VisitRoom(room.getId(), room.getRoomCode(), room.getDisplayLabel(),
                room.getType(), room.getDescription(), room.getCapabilities().stream().sorted().toList(),
                room.getSupportedServiceIds().stream().sorted().toList(), room.isActive(),
                room.getCreatedAt(), room.getUpdatedAt());
    }

    public static VisitRoomsResponse toItemsResponse(List<VisitRoom> rooms) {
        return new VisitRoomsResponse(rooms.stream().map(VisitRoomMapper::toResponse).toList());
    }

    public static VisitRoomsResponse toItemsResponse(List<VisitRoom> rooms,
            Map<UUID, List<ResponsibleStaff>> responsibleStaffByRoom) {
        return new VisitRoomsResponse(rooms.stream().map(room -> toResponse(room,
                responsibleStaffByRoom.getOrDefault(room.id(), List.of()))).toList());
    }

    public static VisitRoomsResponse toPageResponse(Page<VisitRoom> page, List<String> availableTypes,
            Map<UUID, List<ResponsibleStaff>> responsibleStaffByRoom) {
        List<VisitRoomResponse> items = page.getContent().stream()
                .map(room -> toResponse(room, responsibleStaffByRoom.getOrDefault(room.id(), List.of())))
                .toList();
        return new VisitRoomsResponse(items, page.getNumber(), page.getSize(),
                page.getTotalElements(), page.getTotalPages(), availableTypes);
    }

    public static RoomOccupancyResponse toOccupancyResponse(UUID roomId, RoomOccupancy occupancy) {
        List<RoomOccupancyResponse.Occupant> occupants = occupancy.occupants().stream()
                .map(VisitRoomMapper::toOccupantDto)
                .toList();
        List<RoomOccupancyResponse.Occupant> waiting = occupancy.waiting().stream()
                .map(VisitRoomMapper::toOccupantDto)
                .toList();
        return new RoomOccupancyResponse(roomId, occupants.size(), occupants, waiting.size(), waiting);
    }

    private static RoomOccupancyResponse.Occupant toOccupantDto(RoomOccupancy.Occupant occupant) {
        return new RoomOccupancyResponse.Occupant(occupant.patientProfileId(), occupant.fullName(),
                occupant.queueNumber(), occupant.stage(), occupant.status());
    }
}
