"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowRight,
  ClipboardList,
  FlaskConical,
  ListOrdered,
  Search,
} from "lucide-react";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { TableFrame } from "@/components/admin/TableFrame";
import { apiRequest } from "@/lib/api/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  ServiceRoomQueue,
  type ServiceRoomQueueEntry,
} from "@/components/ServiceRoomQueue";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { LaboratoryResultDraft } from "./LaboratoryResultDraft";

type Order = {
  id: string;
  code: string;
  patientName: string | null;
  dateOfBirth: string | null;
  serviceName: string;
  clinicalReason: string;
  paymentStatus: string;
  orderStatus: string;
  labStatus: string | null;
  orderedAt: string | null;
};
type Sample = { code: string; collectedAt: string };
type ResultValue = {
  indicator: string;
  value: string;
  unit: string;
  referenceRange: string;
  comment: string;
  abnormal: boolean | null;
};
function formatBirthDate(value: string | null) {
  if (!value) return "Chưa có thông tin";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : value;
}

function formatOrderDate(value: string | null) {
  if (!value) return "Chưa có thông tin ngày chỉ định";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("vi-VN", {
        dateStyle: "short",
        timeStyle: "short",
      }).format(date);
}

function displayOrderCode(code: string) {
  const identifier = code.replace(/^SO-/i, "");
  return identifier.length > 8
    ? `SO-${identifier.slice(0, 8).toUpperCase()}`
    : code;
}

function displaySampleCode(code: string) {
  const identifier = code.replace(/^LAB-/i, "").replaceAll("-", "");
  return identifier.length > 8
    ? `LAB-${identifier.slice(0, 8).toUpperCase()}`
    : code;
}

function laboratoryReturnUrl(
  screen: "Tổng quan" | "Danh sách chờ" | "Trạng thái chỉ định",
) {
  const view =
    screen === "Danh sách chờ"
      ? "queue"
      : screen === "Trạng thái chỉ định"
        ? "history"
        : "overview";
  return `/laboratory?view=${view}`;
}

function mapEntriesToQueueStatus(entries: ServiceRoomQueueEntry[]) {
  const statusMap: Record<string, string> = {};
  for (const entry of entries) {
    for (const order of entry.orders ?? []) {
      statusMap[order.orderId] = entry.status;
    }
  }
  return statusMap;
}

function CollectionActions({
  order,
  queueStatus,
  onChanged,
}: {
  order: Order;
  queueStatus?: string;
  onChanged: () => void;
}) {
  const [verified, setVerified] = useState(false);
  const [sample, setSample] = useState<Sample | null>(null);
  const [status, setStatus] = useState(order.labStatus);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const blockedByQueue = queueStatus === "WAITING" || queueStatus === "ABSENT";
  useEffect(() => {
    if (order.labStatus !== "COLLECTED") return;
    const controller = new AbortController();
    apiRequest<Sample>(
      `/api/v1/laboratory/orders/${encodeURIComponent(order.id)}/samples/latest`,
      { signal: controller.signal },
    )
      .then((data) => {
        if (!controller.signal.aborted) setSample(data);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError("Không thể tải thông tin mẫu.");
      });
    return () => controller.abort();
  }, [order.id, order.labStatus]);
  async function collect() {
    setPending(true);
    setError("");
    try {
      const data = await apiRequest<Sample>(
        `/api/v1/laboratory/orders/${encodeURIComponent(order.id)}/samples`,
        {
          method: "POST",
          body: JSON.stringify({ identityConfirmed: verified }),
        },
      );
      setSample(data);
      setStatus("COLLECTED");
      onChanged();
    } catch {
      setError(
        "Không thể lưu thao tác. Vui lòng kiểm tra trạng thái và thử lại.",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="space-y-3 border-t pt-4">
      {status === "ASSIGNED" && (
        <>
          {blockedByQueue && (
            <p
              role="status"
              className="rounded-lg border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-warning"
            >
              Bệnh nhân{" "}
              {queueStatus === "ABSENT"
                ? "đang ở trạng thái vắng mặt"
                : "chưa được gọi vào phòng"}
              . Vui lòng nhấn <strong>Gọi tiếp</strong> trong Hàng đợi dịch vụ
              trước khi xác nhận lấy mẫu.
            </p>
          )}
          <label className="flex items-start gap-2">
            <Checkbox
              className="mt-0.5"
              checked={verified}
              disabled={blockedByQueue}
              onCheckedChange={(value) => setVerified(value === true)}
            />
            <span>Tôi đã đối chiếu họ tên và ngày sinh với bệnh nhân.</span>
          </label>
          <Button
            disabled={
              blockedByQueue ||
              !verified ||
              !order.patientName ||
              !order.dateOfBirth ||
              pending
            }
            onClick={() => void collect()}
          >
            Xác nhận lấy mẫu
          </Button>
        </>
      )}
      {sample && (
        <p>
          Mã mẫu:{" "}
          <strong title={sample.code}>{displaySampleCode(sample.code)}</strong>
        </p>
      )}
      {(status === "COLLECTED" || status === "RESULT_AVAILABLE") && (
        <LaboratoryResultDraft
          orderId={order.id}
          approved={status === "RESULT_AVAILABLE"}
          onIssued={() => {
            setStatus("RESULT_AVAILABLE");
            onChanged();
          }}
        />
      )}
      {!status && (
        <p>
          Chỉ định cần thanh toán và được lễ tân phân phòng trước khi lấy mẫu.
        </p>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

function LaboratoryResultHistory({ orderId }: { orderId: string }) {
  const [values, setValues] = useState<ResultValue[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    apiRequest<{ values: ResultValue[] }>(
      `/api/v1/laboratory/orders/${encodeURIComponent(orderId)}/result`,
      { signal: controller.signal },
    )
      .then((result) => {
        if (!controller.signal.aborted) {
          setValues(result.values);
          setError(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [orderId, revision]);

  if (loading)
    return (
      <div
        role="status"
        aria-label="Đang tải kết quả xét nghiệm"
        className="space-y-3"
      >
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-32 w-full rounded-xl" />
      </div>
    );
  if (error)
    return (
      <div role="alert">
        Không thể tải kết quả xét nghiệm.{" "}
        <Button
          variant="outline"
          onClick={() => {
            setLoading(true);
            setRevision((current) => current + 1);
          }}
        >
          Thử lại
        </Button>
      </div>
    );
  if (values.length === 0)
    return (
      <p className="text-sm text-muted-foreground">
        Chưa có dữ liệu chỉ số cho kết quả này.
      </p>
    );

  return (
    <div className="space-y-3">
      <h3 className="font-semibold">Kết quả đã gửi bác sĩ</h3>
      <TableFrame>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Chỉ số</TableHead>
              <TableHead>Kết quả</TableHead>
              <TableHead>Khoảng tham chiếu</TableHead>
              <TableHead>Trạng thái</TableHead>
              <TableHead>Ghi chú</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {values.map((value, index) => (
              <TableRow key={`${value.indicator}-${index}`}>
                <TableCell className="font-medium whitespace-normal">
                  {value.indicator}
                </TableCell>
                <TableCell>
                  {value.value} {value.unit}
                </TableCell>
                <TableCell>{value.referenceRange || "—"}</TableCell>
                <TableCell>
                  {value.abnormal === null
                    ? "Chưa xác định"
                    : value.abnormal
                      ? "Bất thường"
                      : "Bình thường"}
                </TableCell>
                <TableCell className="whitespace-normal">
                  {value.comment || "—"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableFrame>
    </div>
  );
}

export function LaboratoryOrders({
  screen,
  onNavigate,
  orderId,
}: {
  screen: "Tổng quan" | "Danh sách chờ" | "Trạng thái chỉ định";
  onNavigate?: (screen: "Danh sách chờ" | "Trạng thái chỉ định") => void;
  orderId?: string;
}) {
  const router = useRouter();
  const [orders, setOrders] = useState<Order[]>([]);
  const [historyOrders, setHistoryOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState(false);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [query, setQuery] = useState("");
  const [serviceFilter, setServiceFilter] = useState("Tất cả loại xét nghiệm");
  const [historyServiceFilter, setHistoryServiceFilter] =
    useState("Tất cả dịch vụ");
  const [historyDateFilter, setHistoryDateFilter] = useState("");
  const [historyPage, setHistoryPage] = useState(1);
  const [selected, setSelected] = useState<Order | null>(null);
  const [selectedHistory, setSelectedHistory] = useState<Order | null>(null);
  const [queueStatusByOrderId, setQueueStatusByOrderId] = useState<
    Record<string, string>
  >({});
  const handleQueueEntriesChange = useCallback(
    (entries: ServiceRoomQueueEntry[]) => {
      setQueueStatusByOrderId(mapEntriesToQueueStatus(entries));
    },
    [],
  );
  useEffect(() => {
    if (!orderId && screen === "Danh sách chờ") return;
    const controller = new AbortController();
    apiRequest<{
      items: Array<{ id: string; type: string; active: boolean }>;
    }>("/api/v1/staff/rooms?size=100&active=true", {
      signal: controller.signal,
    })
      .then(async ({ items }) => {
        if (controller.signal.aborted) return;
        const labRooms = items.filter(
          (room) => room.active && room.type === "LABORATORY",
        );
        const worklists = await Promise.all(
          labRooms.map((room) =>
            apiRequest<{ entries: ServiceRoomQueueEntry[] }>(
              `/api/v1/queue/rooms/${encodeURIComponent(room.id)}/service-worklist`,
              { signal: controller.signal },
            ).catch(() => ({ entries: [] })),
          ),
        );
        if (!controller.signal.aborted) {
          setQueueStatusByOrderId(
            mapEntriesToQueueStatus(worklists.flatMap((w) => w.entries)),
          );
        }
      })
      .catch(() => {
        // Bỏ qua khi không tải được hàng đợi phòng (tránh chặn xem danh sách chỉ định).
      });
    return () => controller.abort();
  }, [orderId, revision, screen]);
  useEffect(() => {
    const controller = new AbortController();
    apiRequest<{ items: Order[] }>("/api/v1/laboratory/orders", {
      signal: controller.signal,
    })
      .then((result) => {
        if (!controller.signal.aborted) {
          setOrders(result.items);
          if (orderId) {
            setSelected(
              result.items.find((order) => order.id === orderId) ?? null,
            );
          }
          setError(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [orderId, revision]);
  useEffect(() => {
    if (screen !== "Trạng thái chỉ định") return;
    const controller = new AbortController();
    apiRequest<{ items: Order[] }>("/api/v1/laboratory/orders/history", {
      signal: controller.signal,
    })
      .then((result) => {
        if (!controller.signal.aborted) {
          setHistoryOrders(result.items);
          setHistoryError(false);
          if (orderId) {
            setSelectedHistory(
              result.items.find((order) => order.id === orderId) ?? null,
            );
          }
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setHistoryError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setHistoryLoading(false);
      });
    return () => controller.abort();
  }, [orderId, revision, screen]);
  const waiting = orders.filter(
    (order) =>
      order.paymentStatus === "PAID" && order.orderStatus === "ORDERED",
  );
  const sourceOrders = screen === "Trạng thái chỉ định" ? orders : waiting;
  const serviceOptions = [
    ...new Set(
      [...sourceOrders, ...historyOrders].map((order) => order.serviceName),
    ),
  ]
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, "vi"));
  const visible = sourceOrders.filter((order) => {
    const matchesSearch =
      `${order.code} ${displayOrderCode(order.code)} ${order.patientName ?? ""} ${order.serviceName}`
        .toLocaleLowerCase("vi")
        .includes(query.toLocaleLowerCase("vi"));
    const matchesService =
      serviceFilter === "Tất cả loại xét nghiệm" ||
      order.serviceName === serviceFilter;
    return matchesSearch && matchesService;
  });
  const visibleHistory = historyOrders.filter((order) => {
    const matchesSearch =
      `${order.code} ${displayOrderCode(order.code)} ${order.patientName ?? ""} ${order.serviceName}`
        .toLocaleLowerCase("vi")
        .includes(query.toLocaleLowerCase("vi"));
    const matchesService =
      historyServiceFilter === "Tất cả dịch vụ" ||
      order.serviceName === historyServiceFilter;
    const orderDate = order.orderedAt ? new Date(order.orderedAt) : null;
    const orderLocalDate =
      orderDate && !Number.isNaN(orderDate.getTime())
        ? `${orderDate.getFullYear()}-${String(orderDate.getMonth() + 1).padStart(2, "0")}-${String(orderDate.getDate()).padStart(2, "0")}`
        : "";
    const matchesDate =
      !historyDateFilter || orderLocalDate === historyDateFilter;
    return matchesSearch && matchesService && matchesDate;
  });
  const historyPageSize = 10;
  const historyPageCount = Math.max(
    1,
    Math.ceil(visibleHistory.length / historyPageSize),
  );
  const visibleHistoryPage = Math.min(historyPage, historyPageCount);
  const pagedHistory = visibleHistory.slice(
    (visibleHistoryPage - 1) * historyPageSize,
    visibleHistoryPage * historyPageSize,
  );
  if (
    orderId &&
    (loading ||
      (screen === "Trạng thái chỉ định" && historyLoading) ||
      (!selected && !selectedHistory && !error && !historyError))
  )
    return (
      <div
        role="status"
        aria-label="Đang tải chi tiết xét nghiệm"
        className="space-y-4 rounded-xl border bg-card p-5 shadow-sm"
      >
        <Skeleton className="h-9 w-36" />
        <Skeleton className="h-8 w-64" />
        <div className="grid gap-3 sm:grid-cols-2">
          <Skeleton className="h-24 w-full rounded-lg" />
          <Skeleton className="h-24 w-full rounded-lg" />
        </div>
      </div>
    );
  if (orderId && !selected && !selectedHistory)
    return (
      <section className="space-y-4 rounded-xl border bg-card p-5 shadow-sm">
        <Button
          variant="outline"
          onClick={() => router.push(laboratoryReturnUrl(screen))}
        >
          Quay lại danh sách
        </Button>
        <p role="alert">
          {error || historyError
            ? "Không thể tải chi tiết chỉ định. Vui lòng thử lại."
            : "Không tìm thấy chỉ định trong danh sách của phòng được phân công."}
        </p>
      </section>
    );
  if (selectedHistory)
    return (
      <section className="space-y-4 rounded-xl border bg-card p-5 shadow-sm">
        <Button
          variant="outline"
          onClick={() => router.push(laboratoryReturnUrl(screen))}
        >
          Quay lại danh sách
        </Button>
        <div>
          <h2 className="text-lg font-semibold">
            {selectedHistory.serviceName}
          </h2>
          <p
            className="text-sm text-muted-foreground"
            title={selectedHistory.code}
          >
            Mã chỉ định: {displayOrderCode(selectedHistory.code)}
          </p>
        </div>
        <div className="grid gap-2 text-sm sm:grid-cols-2">
          <p>
            Người bệnh:{" "}
            <strong>
              {selectedHistory.patientName ?? "Chưa có thông tin"}
            </strong>
          </p>
          <p>
            Ngày sinh:{" "}
            <strong>{formatBirthDate(selectedHistory.dateOfBirth)}</strong>
          </p>
          <p>
            Ngày chỉ định:{" "}
            <strong>{formatOrderDate(selectedHistory.orderedAt)}</strong>
          </p>
          <p>
            Trạng thái: <strong>Đã có kết quả</strong>
          </p>
          <p className="sm:col-span-2">
            Lý do lâm sàng: {selectedHistory.clinicalReason}
          </p>
        </div>
        <LaboratoryResultHistory orderId={selectedHistory.id} />
      </section>
    );
  if (selected)
    return (
      <section className="space-y-5 rounded-xl border bg-card p-5 shadow-sm sm:p-6">
        <Button
          variant="outline"
          onClick={() =>
            orderId
              ? router.push(laboratoryReturnUrl(screen))
              : setSelected(null)
          }
        >
          Quay lại danh sách
        </Button>
        <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-4">
          <div>
            <p className="text-sm font-medium text-muted-foreground">
              Tiếp nhận mẫu xét nghiệm
            </p>
            <h2 className="mt-1 text-xl font-semibold">
              {selected.serviceName}
            </h2>
            <p
              className="mt-1 text-sm text-muted-foreground"
              title={selected.code}
            >
              Mã chỉ định: {displayOrderCode(selected.code)}
            </p>
          </div>
          <span className="rounded-full bg-primary/10 px-3 py-1 text-sm font-medium text-primary">
            {selected.labStatus === "RESULT_AVAILABLE"
              ? "Đã có kết quả"
              : selected.labStatus === "COLLECTED"
                ? "Đã lấy mẫu"
                : "Chờ lấy mẫu"}
          </span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg bg-muted/40 p-4">
            <p className="text-xs font-medium text-muted-foreground">
              Người bệnh
            </p>
            <p className="mt-1 font-semibold">
              {selected.patientName ?? "Chưa có thông tin"}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Ngày sinh: {formatBirthDate(selected.dateOfBirth)}
            </p>
          </div>
          <div className="rounded-lg bg-muted/40 p-4">
            <p className="text-xs font-medium text-muted-foreground">Dịch vụ</p>
            <p className="mt-1 font-semibold">{selected.serviceName}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Ngày chỉ định: {formatOrderDate(selected.orderedAt)}
            </p>
          </div>
        </div>
        <div>
          <p className="text-sm font-medium">Lý do lâm sàng</p>
          <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">
            {selected.clinicalReason || "Không có thông tin lý do lâm sàng."}
          </p>
        </div>
        <CollectionActions
          key={selected.id}
          order={selected}
          queueStatus={queueStatusByOrderId[selected.id]}
          onChanged={() => setRevision((n) => n + 1)}
        />
      </section>
    );
  return (
    <div className="space-y-5">
      {screen === "Danh sách chờ" && (
        <ServiceRoomQueue
          role="laboratory"
          onEntriesChange={handleQueueEntriesChange}
        />
      )}
      {screen === "Tổng quan" && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-card p-5 shadow-sm sm:p-6">
            <div className="flex items-center gap-4">
              <span className="flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <FlaskConical aria-hidden className="size-6" />
              </span>
              <div>
                <h2 className="text-lg font-semibold">Khu xét nghiệm</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Theo dõi chỉ định đã thanh toán và tiếp nhận mẫu xét nghiệm.
                </p>
              </div>
            </div>
            <Button onClick={() => onNavigate?.("Danh sách chờ")}>
              <ListOrdered aria-hidden className="mr-2 size-4" />
              Mở danh sách chờ
            </Button>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            {[
              {
                label: "Đang chờ",
                count: waiting.length,
                hint: "Chỉ định đã thanh toán",
                icon: ListOrdered,
              },
              {
                label: "Chỉ định hôm nay",
                count: orders.length,
                hint: "Được phân công cho phòng",
                icon: ClipboardList,
              },
              {
                label: "Đã có kết quả",
                count: orders.filter(
                  (order) => order.orderStatus === "RESULTS_AVAILABLE",
                ).length,
                hint: "Chờ bác sĩ xem kết quả",
                icon: FlaskConical,
              },
            ].map(({ label, count, hint, icon: Icon }) => (
              <article
                key={label}
                className="flex items-center justify-between rounded-xl border bg-card p-5 shadow-sm"
              >
                <div>
                  <p className="text-sm font-medium text-muted-foreground">
                    {label}
                  </p>
                  <p className="mt-2 text-3xl font-semibold tabular-nums">
                    {loading || error ? "—" : count.toString().padStart(2, "0")}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
                </div>
                <span className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Icon aria-hidden className="size-5" />
                </span>
              </article>
            ))}
          </div>
        </>
      )}

      <div
        className={
          screen === "Tổng quan"
            ? "grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(280px,0.8fr)]"
            : ""
        }
      >
        <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b p-5">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-semibold">
                  {screen === "Trạng thái chỉ định"
                    ? "Chỉ định xét nghiệm"
                    : "Danh sách chờ xét nghiệm"}
                </h2>
                {!loading && !error ? (
                  <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
                    {visible.length}
                  </span>
                ) : null}
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                {screen === "Tổng quan"
                  ? "Các chỉ định cần được tiếp nhận tiếp theo"
                  : screen === "Danh sách chờ"
                    ? "Chọn một chỉ định để xác nhận lấy mẫu và nhập kết quả xét nghiệm."
                    : "Theo dõi toàn bộ chỉ định đã tiếp nhận và kết quả đã trả."}
              </p>
            </div>
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
              {(screen === "Danh sách chờ" ||
                screen === "Trạng thái chỉ định") && (
                <Select
                  value={serviceFilter}
                  onValueChange={(value) =>
                    setServiceFilter(String(value ?? "Tất cả loại xét nghiệm"))
                  }
                >
                  <SelectTrigger
                    aria-label="Lọc theo loại xét nghiệm"
                    className="w-full sm:w-72 md:w-96"
                  >
                    <SelectValue placeholder="Tất cả loại xét nghiệm" />
                  </SelectTrigger>
                  <SelectContent className="min-w-[min(24rem,calc(100vw-2rem))] max-w-[calc(100vw-2rem)]">
                    <SelectItem value="Tất cả loại xét nghiệm">
                      Tất cả loại xét nghiệm
                    </SelectItem>
                    {serviceOptions.map((serviceName) => (
                      <SelectItem key={serviceName} value={serviceName}>
                        {serviceName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <div className="relative w-full sm:w-72">
                <Search
                  aria-hidden
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  className="pl-9"
                  aria-label="Tìm mã chỉ định hoặc người bệnh"
                  placeholder="Tìm mã chỉ định, người bệnh"
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setHistoryPage(1);
                  }}
                />
              </div>
            </div>
          </div>
          {loading ? (
            <div
              role="status"
              aria-label="Đang tải chỉ định"
              className="space-y-3 p-5"
            >
              <Skeleton className="h-14 w-full rounded-lg" />
              <Skeleton className="h-14 w-full rounded-lg" />
              <Skeleton className="h-14 w-full rounded-lg" />
            </div>
          ) : error ? (
            <div className="p-5" role="alert">
              Không thể tải chỉ định.{" "}
              <Button
                variant="outline"
                onClick={() => {
                  setLoading(true);
                  setRevision((n) => n + 1);
                }}
              >
                Thử lại
              </Button>
            </div>
          ) : visible.length === 0 ? (
            <div className="p-8 text-center">
              <p className="font-medium">
                {query || serviceFilter !== "Tất cả loại xét nghiệm"
                  ? "Không có chỉ định phù hợp"
                  : "Hàng đợi đang trống"}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {query
                  ? "Thử tìm bằng mã chỉ định hoặc tên người bệnh khác."
                  : serviceFilter !== "Tất cả loại xét nghiệm"
                    ? screen === "Trạng thái chỉ định"
                      ? "Không có chỉ định thuộc loại xét nghiệm đã chọn."
                      : "Không có chỉ định chờ thuộc loại xét nghiệm đã chọn."
                    : "Chỉ định sẽ xuất hiện tại đây sau khi được thanh toán và phân công."}
              </p>
            </div>
          ) : (
            <div className="divide-y">
              {visible
                .slice(0, screen === "Tổng quan" ? 4 : undefined)
                .map((order, index) => (
                  <button
                    key={order.id}
                    className="flex w-full cursor-pointer items-center gap-4 p-4 text-left transition-colors hover:bg-secondary/50 sm:p-5"
                    onClick={() =>
                      router.push(
                        `/laboratory/orders/${encodeURIComponent(order.id)}?from=${screen === "Danh sách chờ" ? "queue" : screen === "Trạng thái chỉ định" ? "history" : "overview"}`,
                      )
                    }
                  >
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-sm font-semibold text-primary">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span className="min-w-0 flex-1">
                      <strong className="block truncate">
                        {order.patientName ?? "Chưa có thông tin"}
                      </strong>
                      <span className="mt-1 block truncate text-sm text-muted-foreground">
                        {displayOrderCode(order.code)} · {order.serviceName}
                      </span>
                    </span>
                    {order.orderStatus === "RESULTS_AVAILABLE" ? (
                      <StatusBadge tone="success">Đã có kết quả</StatusBadge>
                    ) : order.orderStatus === "CANCELLED" ? (
                      <StatusBadge tone="danger">Đã hủy</StatusBadge>
                    ) : order.paymentStatus !== "PAID" ? (
                      <StatusBadge tone="warning">Chờ thanh toán</StatusBadge>
                    ) : queueStatusByOrderId[order.id] === "CALLED" ? (
                      <StatusBadge tone="info">Đã gọi</StatusBadge>
                    ) : queueStatusByOrderId[order.id] === "IN_EXAMINATION" ? (
                      <StatusBadge tone="info">Đang thực hiện</StatusBadge>
                    ) : queueStatusByOrderId[order.id] === "ABSENT" ? (
                      <StatusBadge tone="warning">Vắng mặt</StatusBadge>
                    ) : queueStatusByOrderId[order.id] === "WAITING" ? (
                      <StatusBadge tone="neutral">Chờ gọi</StatusBadge>
                    ) : (
                      <StatusBadge tone="neutral">Đang chờ</StatusBadge>
                    )}
                    <ArrowRight
                      aria-hidden
                      className="size-4 shrink-0 text-muted-foreground"
                    />
                  </button>
                ))}
            </div>
          )}
        </section>
        {screen === "Tổng quan" && (
          <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
            <div className="border-b p-5">
              <h2 className="text-lg font-semibold">Công việc của bạn</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Truy cập nhanh
              </p>
            </div>
            <div className="divide-y px-5">
              {[
                {
                  title: "Tiếp nhận mẫu",
                  description: "Đối chiếu người bệnh và xác nhận lấy mẫu",
                  screen: "Danh sách chờ" as const,
                  icon: FlaskConical,
                },
                {
                  title: "Theo dõi chỉ định",
                  description: "Xem trạng thái các chỉ định của phòng",
                  screen: "Trạng thái chỉ định" as const,
                  icon: Activity,
                },
              ].map(({ title, description, screen: target, icon: Icon }) => (
                <button
                  key={title}
                  className="flex w-full items-center gap-3 py-4 text-left transition-colors hover:text-primary"
                  onClick={() => onNavigate?.(target)}
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Icon aria-hidden className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <strong className="block text-sm">{title}</strong>
                    <span className="mt-1 block text-xs text-muted-foreground">
                      {description}
                    </span>
                  </span>
                  <ArrowRight aria-hidden className="size-4 shrink-0" />
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
      {screen === "Trạng thái chỉ định" && (
        <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b p-5">
            <div>
              <h2 className="text-lg font-semibold">Xét nghiệm đã thực hiện</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Lịch sử các xét nghiệm đã có kết quả tại phòng được phân công.
              </p>
            </div>
            <div className="grid w-full gap-2 sm:w-auto sm:grid-cols-2">
              <label className="space-y-1 text-xs text-muted-foreground">
                <span>Lọc theo dịch vụ</span>
                <Select
                  value={historyServiceFilter}
                  onValueChange={(value) => {
                    setHistoryServiceFilter(String(value ?? "Tất cả dịch vụ"));
                    setHistoryPage(1);
                  }}
                >
                  <SelectTrigger
                    aria-label="Lọc lịch sử theo dịch vụ"
                    className="w-full sm:w-72"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="min-w-[min(24rem,calc(100vw-2rem))] max-w-[calc(100vw-2rem)]">
                    <SelectItem value="Tất cả dịch vụ">
                      Tất cả dịch vụ
                    </SelectItem>
                    {[
                      ...new Set(
                        historyOrders.map((order) => order.serviceName),
                      ),
                    ]
                      .filter(Boolean)
                      .sort((a, b) => a.localeCompare(b, "vi"))
                      .map((serviceName) => (
                        <SelectItem key={serviceName} value={serviceName}>
                          {serviceName}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </label>
              <label className="space-y-1 text-xs text-muted-foreground">
                <span>Lọc theo ngày chỉ định</span>
                <Input
                  aria-label="Lọc lịch sử theo ngày chỉ định"
                  type="date"
                  value={historyDateFilter}
                  onChange={(event) => {
                    setHistoryDateFilter(event.target.value);
                    setHistoryPage(1);
                  }}
                />
              </label>
            </div>
          </div>
          {historyLoading ? (
            <div
              role="status"
              aria-label="Đang tải lịch sử xét nghiệm"
              className="space-y-3 p-5"
            >
              <Skeleton className="h-16 w-full rounded-lg" />
              <Skeleton className="h-16 w-full rounded-lg" />
            </div>
          ) : historyError ? (
            <div className="p-5" role="alert">
              Không thể tải lịch sử xét nghiệm.{" "}
              <Button
                variant="outline"
                onClick={() => {
                  setHistoryLoading(true);
                  setRevision((n) => n + 1);
                }}
              >
                Thử lại
              </Button>
            </div>
          ) : visibleHistory.length === 0 ? (
            <p className="p-8 text-center text-sm text-muted-foreground">
              {historyOrders.length === 0
                ? "Chưa có xét nghiệm nào đã hoàn tất trong phòng được phân công."
                : "Không có xét nghiệm phù hợp với ngày, dịch vụ hoặc từ khóa đã chọn."}
            </p>
          ) : (
            <>
              <div className="divide-y">
                {pagedHistory.map((order, index) => (
                  <button
                    key={order.id}
                    className="flex w-full flex-wrap items-center gap-4 p-4 text-left transition-colors hover:bg-secondary/50 sm:p-5"
                    onClick={() =>
                      router.push(
                        `/laboratory/orders/${encodeURIComponent(order.id)}?from=history`,
                      )
                    }
                  >
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-sm font-semibold text-primary">
                      {String(
                        (visibleHistoryPage - 1) * historyPageSize + index + 1,
                      ).padStart(2, "0")}
                    </span>
                    <div className="min-w-0 flex-1">
                      <strong className="block truncate">
                        {order.patientName ?? "Chưa có thông tin người bệnh"}
                      </strong>
                      <span className="mt-1 block text-sm text-muted-foreground">
                        {order.serviceName} · Mã chỉ định{" "}
                        {displayOrderCode(order.code)}
                      </span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        Ngày chỉ định: {formatOrderDate(order.orderedAt)}
                      </span>
                    </div>
                    <span className="shrink-0 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
                      Đã có kết quả
                    </span>
                    <ArrowRight
                      aria-hidden
                      className="size-4 shrink-0 text-muted-foreground"
                    />
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t p-4">
                <p className="text-sm text-muted-foreground">
                  {visibleHistory.length} xét nghiệm · Trang{" "}
                  {visibleHistoryPage}/{historyPageCount}
                </p>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    disabled={visibleHistoryPage <= 1}
                    onClick={() =>
                      setHistoryPage((page) => Math.max(1, page - 1))
                    }
                  >
                    Trước
                  </Button>
                  <Button
                    variant="outline"
                    disabled={visibleHistoryPage >= historyPageCount}
                    onClick={() =>
                      setHistoryPage((page) =>
                        Math.min(historyPageCount, page + 1),
                      )
                    }
                  >
                    Sau
                  </Button>
                </div>
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}
