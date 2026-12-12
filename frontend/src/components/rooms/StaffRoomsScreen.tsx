"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { DoorOpen, RefreshCw, UserCheck, Users } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { TablePagination } from "@/components/admin/TablePagination";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  getStaffRoom,
  getStaffRoomOccupants,
  listStaffRoomsPage,
  type StaffRoom,
  type StaffRoomOccupant,
} from "@/lib/api/staffRoomsApi";
import { messageFromError } from "@/lib/messages/appMessages";

const typeLabels: Record<string, string> = {
  EXAMINATION: "Phòng khám",
  IMAGING: "Chẩn đoán hình ảnh",
  LABORATORY: "Xét nghiệm",
};

const capabilityLabels: Record<string, string> = {
  EXAM_ROOM: "Phòng khám",
  IMAGING_ROOM: "Chẩn đoán hình ảnh",
  LAB_ROOM: "Xét nghiệm",
};

const stageLabels: Record<string, string> = {
  EXAM: "Khám bệnh",
  SERVICE: "Thực hiện dịch vụ",
  RESULT_REVIEW: "Đọc kết quả",
};

const occupancyStatusLabels: Record<string, string> = {
  CALLED: "Đã gọi vào",
  IN_EXAMINATION: "Đang khám / thực hiện",
};

const staffRoleLabels: Record<string, string> = {
  DOCTOR: "Bác sĩ",
  LAB_TECHNICIAN: "Kỹ thuật viên xét nghiệm",
  IMAGING_TECHNICIAN: "Kỹ thuật viên chẩn đoán hình ảnh",
  RECEPTIONIST: "Lễ tân",
};

function formatCapabilities(room: StaffRoom): string[] {
  const roomTypeLabel = typeLabels[room.type] ?? room.type;
  return room.capabilities
    .map((cap) => capabilityLabels[cap] ?? cap)
    .filter((label) => label !== roomTypeLabel);
}

/**
 * UC-64: phòng và tình trạng dùng chung cho lễ tân, bác sĩ, kỹ thuật viên (và shell xét nghiệm của Long).
 * Danh sách đã được BE lọc theo vai trò nên màn hình không tự lọc quyền.
 */
export function StaffRoomsScreen({
  embedded = false,
  showOccupants = false,
  hideReceptionCounters = false,
}: {
  embedded?: boolean;
  showOccupants?: boolean;
  hideReceptionCounters?: boolean;
}) {
  const [rooms, setRooms] = useState<StaffRoom[]>([]);
  const [availableTypes, setAvailableTypes] = useState<string[]>([]);
  const [page, setPage] = useState(0);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [type, setType] = useState("all");
  const [availability, setAvailability] = useState("all");
  const [detail, setDetail] = useState<StaffRoom | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [occupants, setOccupants] = useState<StaffRoomOccupant[] | null>(null);
  const [waiting, setWaiting] = useState<StaffRoomOccupant[] | null>(null);
  const [occupantsLoading, setOccupantsLoading] = useState(false);
  const [occupantsError, setOccupantsError] = useState<string | null>(null);
  const [occupantsReload, setOccupantsReload] = useState(0);
  const detailRequestId = useRef(0);
  const detailPanelRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const trimmed = search.trim();
    const timer = window.setTimeout(
      () => setDebouncedSearch(trimmed),
      trimmed ? 250 : 0,
    );
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    listStaffRoomsPage(
      {
        page,
        size: 6,
        search: debouncedSearch || undefined,
        type: type === "all" ? undefined : type,
        active: availability === "all" ? undefined : availability === "active",
        excludeReception: hideReceptionCounters,
      },
      controller.signal,
    )
      .then((result) => {
        if (controller.signal.aborted) return;
        setRooms(result.items);
        setTotalItems(result.totalItems);
        setTotalPages(result.totalPages);
        setAvailableTypes(result.availableTypes);
        setError(null);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(messageFromError(cause));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [
    availability,
    debouncedSearch,
    hideReceptionCounters,
    page,
    reload,
    type,
  ]);

  const detailRoomId = detail?.id;
  useEffect(() => {
    if (!showOccupants || !detailRoomId) return;
    const controller = new AbortController();
    let active = true;
    const loadOccupants = async () => {
      setOccupantsLoading(true);
      try {
        const result = await getStaffRoomOccupants(
          detailRoomId,
          controller.signal,
        );
        if (!active) return;
        setOccupants(result.occupants);
        setWaiting(result.waiting ?? []);
        setOccupantsError(null);
      } catch (cause) {
        if (active && !controller.signal.aborted)
          setOccupantsError(messageFromError(cause));
      } finally {
        if (active) setOccupantsLoading(false);
      }
    };
    void loadOccupants();
    const interval = window.setInterval(() => void loadOccupants(), 15_000);
    return () => {
      active = false;
      controller.abort();
      window.clearInterval(interval);
    };
  }, [detailRoomId, occupantsReload, showOccupants]);

  const matches = rooms;
  const typeOptions = useMemo(
    () =>
      availableTypes.length > 0
        ? availableTypes
        : [...new Set(rooms.map((room) => room.type))],
    [availableTypes, rooms],
  );

  async function openDetail(room: StaffRoom) {
    const requestId = ++detailRequestId.current;
    setDetailError(null);
    setDetail(room);
    setOccupants(null);
    setWaiting(null);
    setOccupantsError(null);
    setOccupantsLoading(showOccupants);
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      window.requestAnimationFrame(() => {
        detailPanelRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "nearest",
        });
      });
    }
    try {
      const current = await getStaffRoom(room.id);
      if (requestId === detailRequestId.current) setDetail(current);
    } catch (cause) {
      if (requestId === detailRequestId.current) {
        setDetail(null);
        setDetailError(messageFromError(cause));
      }
    }
  }

  function closeDetail() {
    detailRequestId.current += 1;
    setDetail(null);
    setDetailError(null);
    setOccupants(null);
    setWaiting(null);
    setOccupantsError(null);
    setOccupantsLoading(false);
  }

  return (
    <div className="space-y-4">
      {embedded ? (
        <h2 className="text-lg font-semibold">Phòng và tình trạng</h2>
      ) : (
        <PageHeader
          title="Phòng và tình trạng"
          description="Phòng thuộc phạm vi công việc của bạn, loại phòng và tình trạng hoạt động."
        />
      )}
      <div className="flex flex-wrap gap-3">
        <Input
          aria-label="Tìm phòng hoặc dịch vụ"
          className="max-w-sm"
          placeholder="Tìm phòng, mã phòng hoặc khả năng…"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(0);
          }}
        />
        <NativeSelect
          aria-label="Loại phòng"
          value={type}
          onChange={(event) => {
            setType(event.target.value);
            setPage(0);
          }}
        >
          <option value="all">Tất cả loại phòng</option>
          {typeOptions.map((value) => (
            <option key={value} value={value}>
              {typeLabels[value] ?? value}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label="Tình trạng"
          value={availability}
          onChange={(event) => {
            setAvailability(event.target.value);
            setPage(0);
          }}
        >
          <option value="all">Tất cả tình trạng</option>
          <option value="active">Hoạt động</option>
          <option value="inactive">Tạm ngưng</option>
        </NativeSelect>
      </div>
      {loading ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(21rem,1fr)]">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            {[0, 1, 2, 3].map((item) => (
              <Skeleton key={item} className="h-32 rounded-lg" />
            ))}
          </div>
          <Skeleton className="h-64 rounded-lg" />
        </div>
      ) : error ? (
        <div role="alert" className="space-y-2">
          <p className="text-destructive">{error}</p>
          <Button
            variant="outline"
            onClick={() => {
              setLoading(true);
              setReload((value) => value + 1);
            }}
          >
            Thử lại
          </Button>
        </div>
      ) : matches.length === 0 ? (
        <p role="status" className="text-muted-foreground">
          Không có phòng phù hợp.
        </p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(21rem,1fr)] lg:items-start">
          <div className="space-y-4">
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              {matches.map((room) => {
                const isSelected = detail?.id === room.id;
                const visibleCapabilities = formatCapabilities(room);
                return (
                  <li
                    key={room.id}
                    className={`flex flex-col justify-between gap-3 rounded-lg border bg-card p-4 transition-colors motion-reduce:transition-none ${
                      isSelected
                        ? "border-primary bg-accent/40 ring-1 ring-primary/25"
                        : "hover:border-primary/40"
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h2 className="truncate font-medium">{room.name}</h2>
                          <p className="text-xs text-muted-foreground">
                            {room.code} · {typeLabels[room.type] ?? room.type}
                          </p>
                        </div>
                        <StatusBadge tone={room.active ? "success" : "warning"}>
                          {room.active ? "Hoạt động" : "Tạm ngưng"}
                        </StatusBadge>
                      </div>
                      {visibleCapabilities.length > 0 && (
                        <p className="text-xs text-muted-foreground">
                          {visibleCapabilities.join(", ")}
                        </p>
                      )}
                      {room.responsibleStaff.length > 0 ? (
                        <p className="text-sm text-muted-foreground">
                          <span className="font-medium text-foreground">
                            Phụ trách:{" "}
                          </span>
                          {room.responsibleStaff
                            .map(
                              (staff) =>
                                `${staff.fullName} · ${staffRoleLabels[staff.role] ?? staff.role}`,
                            )
                            .join(", ")}
                        </p>
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          Chưa có người phụ trách tại thời điểm hiện tại.
                        </p>
                      )}
                    </div>
                    <div className="flex items-center justify-end border-t pt-2">
                      <Button
                        variant={isSelected ? "secondary" : "ghost"}
                        size="sm"
                        aria-pressed={isSelected}
                        onClick={() => void openDetail(room)}
                      >
                        Chi tiết
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
            <TablePagination
              page={page}
              totalPages={totalPages}
              totalItems={totalItems}
              onPageChange={setPage}
            />
          </div>

          <section
            ref={detailPanelRef}
            aria-label="Chi tiết phòng"
            className="rounded-lg border bg-card p-4 lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto"
          >
            {detailError ? (
              <p role="alert" className="text-sm text-destructive">
                {detailError}
              </p>
            ) : !detail ? (
              <div className="flex flex-col items-center justify-center gap-2 py-10 text-center text-sm text-muted-foreground">
                <DoorOpen
                  className="size-8 text-muted-foreground/70"
                  aria-hidden="true"
                />
                <p>Chọn một phòng ở danh sách bên trái để xem chi tiết.</p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3 border-b pb-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-semibold">{detail.name}</h2>
                      <StatusBadge tone={detail.active ? "success" : "warning"}>
                        {detail.active ? "Hoạt động" : "Tạm ngưng"}
                      </StatusBadge>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {detail.code} · {typeLabels[detail.type] ?? detail.type}
                    </p>
                  </div>
                  <Button variant="outline" size="sm" onClick={closeDetail}>
                    Đóng
                  </Button>
                </div>

                {showOccupants ? (
                  <>
                    <div className="space-y-2 rounded-md border bg-muted/40 p-3">
                      <div className="flex items-center gap-2 text-sm font-medium">
                        <UserCheck
                          className="size-4 text-primary"
                          aria-hidden="true"
                        />
                        <span>Người phụ trách</span>
                      </div>
                      {detail.responsibleStaff.length > 0 ? (
                        <ul className="space-y-1 text-sm">
                          {detail.responsibleStaff.map((staff, idx) => (
                            <li
                              key={`${staff.fullName}-${staff.role}-${idx}`}
                              className="flex flex-wrap items-center justify-between gap-2"
                            >
                              <span className="font-medium">
                                {staff.fullName}
                              </span>
                              <span className="text-xs text-muted-foreground">
                                {staffRoleLabels[staff.role] ?? staff.role}
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          Chưa có người phụ trách tại thời điểm hiện tại.
                        </p>
                      )}
                    </div>

                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-sm font-semibold">
                          <Users
                            className="size-4 text-primary"
                            aria-hidden="true"
                          />
                          <span>Theo dõi bệnh nhân</span>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={occupantsLoading}
                          onClick={() =>
                            setOccupantsReload((value) => value + 1)
                          }
                        >
                          <RefreshCw
                            className={`mr-1.5 size-3.5 ${occupantsLoading ? "animate-spin" : ""}`}
                            aria-hidden="true"
                          />
                          {occupantsLoading ? "Đang tải..." : "Làm mới"}
                        </Button>
                      </div>

                      {occupantsLoading && occupants === null ? (
                        <div
                          className="space-y-2"
                          role="status"
                          aria-label="Đang tải người trong phòng"
                        >
                          <Skeleton className="h-10 w-full rounded-md" />
                          <Skeleton className="h-10 w-full rounded-md" />
                        </div>
                      ) : occupantsError ? (
                        <p role="alert" className="text-sm text-destructive">
                          Không thể tải danh sách bệnh nhân: {occupantsError}
                        </p>
                      ) : (
                        <>
                          <PatientQueueList
                            title="Đang ở trong phòng"
                            items={occupants ?? []}
                            emptyText="Hiện không có bệnh nhân nào đang được gọi hoặc phục vụ trong phòng."
                            showStatus
                          />
                          <PatientQueueList
                            title="Đang xếp hàng vào phòng"
                            items={waiting ?? []}
                            emptyText="Hiện không có bệnh nhân nào đang xếp hàng chờ vào phòng."
                          />
                        </>
                      )}
                    </div>
                  </>
                ) : (
                  <dl className="grid grid-cols-[9rem_1fr] gap-2 text-sm">
                    <dt className="text-muted-foreground">Mã phòng</dt>
                    <dd>{detail.code}</dd>
                    <dt className="text-muted-foreground">Loại phòng</dt>
                    <dd>{typeLabels[detail.type] ?? detail.type}</dd>
                    <dt className="text-muted-foreground">Mô tả</dt>
                    <dd>{detail.description || "Chưa cập nhật"}</dd>
                    <dt className="text-muted-foreground">Dịch vụ hỗ trợ</dt>
                    <dd>{detail.supportedServiceCount}</dd>
                    <dt className="text-muted-foreground">Tình trạng</dt>
                    <dd>{detail.active ? "Hoạt động" : "Tạm ngưng"}</dd>
                    <dt className="text-muted-foreground">Người phụ trách</dt>
                    <dd>
                      {detail.responsibleStaff.length > 0
                        ? detail.responsibleStaff
                            .map(
                              (staff) =>
                                `${staff.fullName} · ${staffRoleLabels[staff.role] ?? staff.role}`,
                            )
                            .join(", ")
                        : "Chưa có người phụ trách tại thời điểm hiện tại"}
                    </dd>
                  </dl>
                )}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

function PatientQueueList({
  title,
  items,
  emptyText,
  showStatus = false,
}: {
  title: string;
  items: StaffRoomOccupant[];
  emptyText: string;
  showStatus?: boolean;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">
          {title} ({items.length})
        </h3>
      </div>
      {items.length === 0 ? (
        <p className="rounded-md border border-dashed px-3 py-2.5 text-sm text-muted-foreground">
          {emptyText}
        </p>
      ) : (
        <ul className="divide-y rounded-md border">
          {items.map((patient) => (
            <li
              key={`${patient.patientProfileId}-${patient.stage}-${patient.status}`}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
            >
              <div className="min-w-0 space-y-0.5">
                <p className="font-medium">{patient.fullName}</p>
                <p className="text-xs text-muted-foreground">
                  {patient.queueNumber === null
                    ? "Chưa có số thứ tự"
                    : `Số ${patient.queueNumber}`}
                  {` · ${stageLabels[patient.stage] ?? patient.stage}`}
                </p>
              </div>
              {showStatus && (
                <StatusBadge
                  tone={
                    patient.status === "IN_EXAMINATION" ? "success" : "warning"
                  }
                >
                  {occupancyStatusLabels[patient.status] ?? patient.status}
                </StatusBadge>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
