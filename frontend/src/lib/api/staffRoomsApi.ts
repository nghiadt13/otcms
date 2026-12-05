import { apiRequest } from "@/lib/api/client";

/** Phòng trong phạm vi công việc của người đăng nhập (UC-64), do BE lọc theo vai trò. */
export type StaffRoom = {
  id: string;
  code: string;
  name: string;
  type: string;
  description: string;
  capabilities: string[];
  supportedServiceCount: number;
  responsibleStaff: StaffRoomResponsible[];
  active: boolean;
};

export type StaffRoomResponsible = {
  fullName: string;
  role: string;
};

export type StaffRoomOccupant = {
  patientProfileId: string;
  fullName: string;
  queueNumber: number | null;
  stage: string;
  status: string;
};

type RoomDto = {
  id: string;
  roomCode: string;
  displayLabel: string;
  type: string;
  description: string | null;
  capabilities: string[] | null;
  supportedServiceIds: string[] | null;
  responsibleStaff?: StaffRoomResponsible[] | null;
  active: boolean;
};

function toRoom(room: RoomDto): StaffRoom {
  return {
    id: room.id,
    code: room.roomCode,
    name: room.displayLabel || room.roomCode,
    type: room.type,
    description: room.description ?? "",
    capabilities: room.capabilities ?? [],
    supportedServiceCount: room.supportedServiceIds?.length ?? 0,
    responsibleStaff: room.responsibleStaff ?? [],
    active: room.active,
  };
}

export type StaffRoomPage = {
  items: StaffRoom[];
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
  availableTypes: string[];
};

export type StaffRoomQueryParams = {
  page?: number;
  size?: number;
  search?: string;
  type?: string;
  active?: boolean;
  excludeReception?: boolean;
};

type RoomPageDto = {
  items: RoomDto[];
  page?: number;
  size?: number;
  totalItems?: number;
  totalPages?: number;
  availableTypes?: string[];
};

export async function listStaffRoomsPage(
  params: StaffRoomQueryParams = {},
  signal?: AbortSignal,
): Promise<StaffRoomPage> {
  const query = new URLSearchParams();
  query.set("page", String(params.page ?? 0));
  query.set("size", String(params.size ?? 6));
  if (params.search?.trim()) query.set("search", params.search.trim());
  if (params.type && params.type !== "all") query.set("type", params.type);
  if (params.active !== undefined) query.set("active", String(params.active));
  if (params.excludeReception) query.set("excludeReception", "true");

  const data = await apiRequest<RoomPageDto>(
    `/api/v1/staff/rooms?${query.toString()}`,
    { signal },
  );
  const items = data.items.map(toRoom);
  return {
    items,
    page: data.page ?? params.page ?? 0,
    size: data.size ?? params.size ?? 6,
    totalItems: data.totalItems ?? items.length,
    totalPages: data.totalPages ?? (items.length === 0 ? 0 : 1),
    availableTypes:
      data.availableTypes && data.availableTypes.length > 0
        ? data.availableTypes
        : [...new Set(items.map((room) => room.type))],
  };
}

export async function listStaffRooms(
  signal?: AbortSignal,
): Promise<StaffRoom[]> {
  const { items } = await apiRequest<{ items: RoomDto[] }>(
    "/api/v1/staff/rooms",
    { signal },
  );
  return items.map(toRoom);
}

/** BE trả MSG-50 khi phòng không tồn tại hoặc nằm ngoài phạm vi của người dùng. */
export async function getStaffRoom(
  roomId: string,
  signal?: AbortSignal,
): Promise<StaffRoom> {
  return toRoom(
    await apiRequest<RoomDto>(
      `/api/v1/staff/rooms/${encodeURIComponent(roomId)}`,
      { signal },
    ),
  );
}

/** Current patients being called/served and patients waiting in queue; available to reception staff only. */
export function getStaffRoomOccupants(roomId: string, signal?: AbortSignal) {
  return apiRequest<{
    roomId: string;
    count: number;
    occupants: StaffRoomOccupant[];
    waitingCount?: number;
    waiting?: StaffRoomOccupant[];
  }>(`/api/v1/staff/rooms/${encodeURIComponent(roomId)}/occupants`, { signal });
}
