"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FlaskConical, Search, ScanLine, Wallet } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { RefreshButton } from "@/components/RefreshButton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { messageFromError } from "@/lib/messages/appMessages";
import { formatVisitDisplayId } from "@/lib/format/visitDisplayId";
import {
  getClinicalVisitOrderPaymentItems,
  type BillingInvoice,
  type ClinicalVisitOrderPaymentItems,
} from "@/lib/api/billingApi";
import {
  dispatchClinicalImagingRound,
  dispatchLaboratoryOrder,
  listClinicalImagingRoomOptions,
  listClinicalOrderingRounds,
  listLaboratoryRooms,
  type ClinicalOrderingRound,
  type ClinicalRoundOrder,
  type ClinicalRoundVisitCounts,
  type ImagingQueueRoom,
} from "../api/receptionLiveApi";
import { CounterPaymentForm } from "./CounterPaymentForm";
import { PaymentReceiptDialog } from "./PaymentReceiptDialog";
import { ServiceOrderRoomTransferDialog } from "./ServiceOrderRoomTransferDialog";
import { money } from "./ReceptionUi";

type OrderEntry = {
  round: ClinicalOrderingRound;
  order: ClinicalRoundOrder;
};

type VisitStatus = "PAYMENT" | "DISPATCH" | "SENT" | "CANCELLED";
type StatusFilter = "ALL" | "PAYMENT" | "DISPATCH" | "SENT";
type ServiceType = "IMAGING" | "LABORATORY";

type VisitGroup = {
  visitId: string;
  patientProfileId: string;
  patientName: string;
  orderedAt: string;
  rounds: ClinicalOrderingRound[];
  entries: OrderEntry[];
  activeEntries: OrderEntry[];
  pendingPayment: OrderEntry[];
  pendingDispatch: OrderEntry[];
  amount: number;
  amountDue: number;
  status: VisitStatus;
};

const statusPresentation: Record<
  VisitStatus,
  { label: string; className: string }
> = {
  PAYMENT: {
    label: "Chờ thu tiền",
    className: "bg-warning-soft text-warning",
  },
  DISPATCH: {
    label: "Chờ điều phối",
    className: "bg-secondary text-secondary-foreground",
  },
  SENT: {
    label: "Đã điều phối",
    className: "bg-success-soft text-success",
  },
  CANCELLED: {
    label: "Đã hủy",
    className: "bg-muted text-muted-foreground",
  },
};

function isOrderDispatched(order: ClinicalRoundOrder) {
  if (order.orderStatus === "CANCELLED") return false;
  if (order.serviceType === "IMAGING") {
    return Boolean(order.diagnostic && order.diagnostic.status !== "CANCELLED");
  }
  if (order.serviceType === "LABORATORY") {
    return Boolean(
      order.laboratoryAssignment?.status || order.orderStatus !== "ORDERED",
    );
  }
  return false;
}

function collectVisits(rounds: ClinicalOrderingRound[]): VisitGroup[] {
  const grouped = new Map<string, ClinicalOrderingRound[]>();
  for (const round of rounds) {
    const existing = grouped.get(round.visitId) ?? [];
    existing.push(round);
    grouped.set(round.visitId, existing);
  }

  return Array.from(grouped.entries())
    .map(([visitId, visitRounds]) => {
      const orderedRounds = [...visitRounds].sort(
        (left, right) => left.roundNumber - right.roundNumber,
      );
      const newestRound = orderedRounds.reduce((latest, round) =>
        new Date(round.orderedAt).getTime() >
        new Date(latest.orderedAt).getTime()
          ? round
          : latest,
      );
      const entries = orderedRounds.flatMap((round) =>
        round.orders.map((order) => ({ round, order })),
      );
      const activeEntries = entries.filter(
        ({ order }) => order.orderStatus !== "CANCELLED",
      );
      const pendingPayment = activeEntries.filter(
        ({ order }) => order.paymentStatus !== "PAID",
      );
      const pendingDispatch = activeEntries.filter(
        ({ order }) =>
          order.paymentStatus === "PAID" &&
          order.orderStatus === "ORDERED" &&
          !isOrderDispatched(order),
      );
      const status: VisitStatus =
        activeEntries.length === 0
          ? "CANCELLED"
          : pendingPayment.length > 0
            ? "PAYMENT"
            : pendingDispatch.length > 0
              ? "DISPATCH"
              : "SENT";

      return {
        visitId,
        patientProfileId: newestRound.patientProfileId,
        patientName: newestRound.patientName ?? "Bệnh nhân",
        orderedAt: newestRound.orderedAt,
        rounds: orderedRounds,
        entries,
        activeEntries,
        pendingPayment,
        pendingDispatch,
        amount: activeEntries.reduce(
          (sum, { order }) => sum + order.priceSnapshot,
          0,
        ),
        amountDue: pendingPayment.reduce(
          (sum, { order }) => sum + order.priceSnapshot,
          0,
        ),
        status,
      };
    })
    .sort(
      (left, right) =>
        new Date(right.orderedAt).getTime() -
        new Date(left.orderedAt).getTime(),
    );
}

function commonRoomsFor(
  entries: OrderEntry[],
  roomOptions: Record<string, ImagingQueueRoom[]>,
) {
  if (entries.length === 0) return [];
  const firstRooms = roomOptions[entries[0].order.orderId] ?? [];
  return firstRooms.filter((room) =>
    entries.every((entry) =>
      (roomOptions[entry.order.orderId] ?? []).some(
        (candidate) => candidate.roomId === room.roomId,
      ),
    ),
  );
}

function initialRoomSelections(
  rounds: ClinicalOrderingRound[],
  roomOptions: Record<string, ImagingQueueRoom[]>,
) {
  const selected: Record<string, string> = {};
  const visits = collectVisits(rounds);

  for (const visit of visits) {
    for (const entry of visit.pendingDispatch) {
      const rooms = roomOptions[entry.order.orderId] ?? [];
      if (rooms.length === 1) selected[entry.order.orderId] = rooms[0].roomId;
    }

    for (const serviceType of ["IMAGING", "LABORATORY"] as const) {
      const entries = visit.pendingDispatch.filter(
        ({ order }) => order.serviceType === serviceType,
      );
      const sharedRooms = commonRoomsFor(entries, roomOptions);
      if (sharedRooms.length === 1) {
        entries.forEach(({ order }) => {
          selected[order.orderId] = sharedRooms[0].roomId;
        });
      }
    }
  }
  return selected;
}

function formatOrderTime(value: string) {
  return new Date(value).toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

async function loadRoundQueue(page: number, signal?: AbortSignal) {
  const result = await listClinicalOrderingRounds(page, signal);
  const imagingIds = result.items.flatMap((round) =>
    round.orders
      .filter(
        (order) =>
          order.serviceType === "IMAGING" &&
          order.orderStatus === "ORDERED" &&
          order.paymentStatus === "PAID" &&
          !order.diagnostic,
      )
      .map((order) => order.orderId),
  );
  const laboratoryIds = result.items.flatMap((round) =>
    round.orders
      .filter(
        (order) =>
          order.serviceType === "LABORATORY" &&
          order.orderStatus === "ORDERED" &&
          order.paymentStatus === "PAID",
      )
      .map((order) => order.orderId),
  );
  const [imagingRooms, laboratoryRooms] = await Promise.all([
    listClinicalImagingRoomOptions(imagingIds, signal),
    Promise.all(
      laboratoryIds.map(async (serviceOrderId) => ({
        serviceOrderId,
        items: await listLaboratoryRooms(serviceOrderId, signal),
      })),
    ),
  ]);
  return { result, options: [...imagingRooms, ...laboratoryRooms] };
}

export function ClinicalRoundOrdersScreen() {
  const [rounds, setRounds] = useState<ClinicalOrderingRound[]>([]);
  const [globalCounts, setGlobalCounts] =
    useState<ClinicalRoundVisitCounts | null>(null);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [selectedVisitId, setSelectedVisitId] = useState<string | null>(null);
  const [confirmingDispatchVisitId, setConfirmingDispatchVisitId] = useState<
    string | null
  >(null);
  const [visitPayment, setVisitPayment] = useState<{
    visitId: string;
    invoice: BillingInvoice;
    blockedReason: string | null;
    resumableAttempt: ClinicalVisitOrderPaymentItems["resumableAttempt"];
    resumableItemIds: string[];
  } | null>(null);
  const [receiptId, setReceiptId] = useState<string | null>(null);
  const busy = useRef(false);
  const [roomOptions, setRoomOptions] = useState<
    Record<string, ImagingQueueRoom[]>
  >({});
  const [selectedRooms, setSelectedRooms] = useState<Record<string, string>>(
    {},
  );
  const [individualRoomChoice, setIndividualRoomChoice] = useState<
    Record<string, boolean>
  >({});
  const [moving, setMoving] = useState<{
    orderId: string;
    serviceName: string;
    roomId: string;
    serviceType: "IMAGING" | "LABORATORY";
  } | null>(null);

  const applyQueue = useCallback(
    ({ result, options }: Awaited<ReturnType<typeof loadRoundQueue>>) => {
      const optionsByOrder = Object.fromEntries(
        options.map((row) => [row.serviceOrderId, row.items]),
      );
      setRoomOptions(optionsByOrder);
      setSelectedRooms(initialRoomSelections(result.items, optionsByOrder));
      setRounds(result.items);
      setGlobalCounts(result.counts ?? null);
      setHasMore(result.hasMore);
    },
    [],
  );

  const reload = useCallback(
    async (signal?: AbortSignal) => {
      const result = await loadRoundQueue(page, signal);
      if (!signal?.aborted) applyQueue(result);
    },
    [page, applyQueue],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadRoundQueue(page, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) applyQueue(result);
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setError(messageFromError(cause));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [page, applyQueue]);

  const visits = useMemo(() => collectVisits(rounds), [rounds]);
  const filteredVisits = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("vi");
    return visits.filter((visit) => {
      const matchesStatus =
        statusFilter === "ALL" || visit.status === statusFilter;
      const matchesSearch =
        !query ||
        visit.patientName.toLocaleLowerCase("vi").includes(query) ||
        formatVisitDisplayId(visit.visitId)
          .toLocaleLowerCase("vi")
          .includes(query);
      return matchesStatus && matchesSearch;
    });
  }, [visits, search, statusFilter]);
  const selectedVisit =
    filteredVisits.find((visit) => visit.visitId === selectedVisitId) ??
    filteredVisits[0] ??
    null;
  const confirmingVisit =
    visits.find((visit) => visit.visitId === confirmingDispatchVisitId) ?? null;
  const confirmationRoomGroups = useMemo(() => {
    if (!confirmingVisit) return [];
    const groups = new Map<string, OrderEntry[]>();
    for (const entry of confirmingVisit.pendingDispatch) {
      const roomId = selectedRooms[entry.order.orderId];
      if (!roomId) continue;
      const current = groups.get(roomId) ?? [];
      current.push(entry);
      groups.set(roomId, current);
    }
    return Array.from(groups.entries()).map(([roomId, entries]) => {
      const room = roomOptions[entries[0].order.orderId]?.find(
        (option) => option.roomId === roomId,
      );
      return {
        roomId,
        roomLabel: room
          ? room.roomCode + " · " + room.displayLabel
          : "Phòng thực hiện",
        entries,
      };
    });
  }, [confirmingVisit, selectedRooms, roomOptions]);

  async function action(work: () => Promise<void>) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError("");
    setNotice("");
    try {
      await work();
    } catch {
      setError(
        "Chưa thực hiện được thao tác. Vui lòng tải lại và kiểm tra trạng thái.",
      );
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  async function openVisitPayment(visitId: string) {
    await action(async () => {
      const preview: ClinicalVisitOrderPaymentItems =
        await getClinicalVisitOrderPaymentItems(visitId);
      const total = preview.items.reduce(
        (sum, item) => sum + item.lineTotal,
        0,
      );
      setVisitPayment({
        visitId,
        blockedReason: preview.blockedReason,
        resumableAttempt: preview.resumableAttempt,
        resumableItemIds: preview.resumableItemIds,
        invoice: {
          id: visitId,
          invoiceNumber: "Lượt khám " + formatVisitDisplayId(visitId),
          appointmentId: null,
          visitId,
          status: "OPEN",
          totalAmount: total,
          paidAmount: 0,
          outstandingBalance: total,
          issuedAt: new Date().toISOString(),
          items: preview.items.map((item, index) => ({
            id: item.itemId,
            lineNumber: index + 1,
            serviceId: null,
            description:
              item.serviceName +
              " · " +
              (item.serviceType === "IMAGING" ? "CĐHA" : "Xét nghiệm") +
              " · Đợt " +
              item.roundNumber,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            lineTotal: item.lineTotal,
            status: item.status,
          })),
        },
      });
    });
  }

  function selectGroupRoom(
    visit: VisitGroup,
    serviceType: ServiceType,
    roomId: string,
  ) {
    const entries = visit.pendingDispatch.filter(
      ({ order }) => order.serviceType === serviceType,
    );
    setSelectedRooms((current) => ({
      ...current,
      ...Object.fromEntries(
        entries.map(({ order }) => [order.orderId, roomId]),
      ),
    }));
  }

  function roomChoiceKey(visitId: string, serviceType: ServiceType) {
    return visitId + ":" + serviceType;
  }

  async function dispatchVisit(visit: VisitGroup) {
    await action(async () => {
      const failures: string[] = [];
      let sentCount = 0;
      const imagingByRound = new Map<string, OrderEntry[]>();
      const laboratoryEntries = visit.pendingDispatch.filter(
        ({ order }) => order.serviceType === "LABORATORY",
      );

      for (const entry of visit.pendingDispatch) {
        if (entry.order.serviceType !== "IMAGING") continue;
        const group = imagingByRound.get(entry.round.roundId) ?? [];
        group.push(entry);
        imagingByRound.set(entry.round.roundId, group);
      }

      for (const [roundId, entries] of imagingByRound) {
        try {
          await dispatchClinicalImagingRound(
            roundId,
            entries.map(({ order }) => ({
              serviceOrderId: order.orderId,
              roomId: selectedRooms[order.orderId],
            })),
          );
          sentCount += entries.length;
        } catch {
          failures.push(
            ...entries.map(({ order }) => order.serviceName + " (CĐHA)"),
          );
        }
      }

      for (const { order } of laboratoryEntries) {
        try {
          await dispatchLaboratoryOrder(
            order.orderId,
            selectedRooms[order.orderId],
          );
          sentCount += 1;
        } catch {
          failures.push(order.serviceName + " (xét nghiệm)");
        }
      }

      let refreshFailed = false;
      try {
        await reload();
      } catch {
        refreshFailed = true;
      }
      if (failures.length > 0) {
        setError(
          "Đã gửi " +
            sentCount +
            " chỉ định. Chưa gửi được: " +
            failures.join(", ") +
            ". Hãy kiểm tra trạng thái rồi thử lại.",
        );
      } else if (refreshFailed) {
        setError("Đã gửi chỉ định nhưng chưa tải lại được danh sách.");
      } else if (sentCount > 0) {
        setNotice("Đã gửi " + sentCount + " chỉ định đến phòng thực hiện.");
      }
    });
  }

  const counts = useMemo(
    () => ({
      PAYMENT: visits.filter((visit) => visit.status === "PAYMENT").length,
      DISPATCH: visits.filter((visit) => visit.status === "DISPATCH").length,
      SENT: visits.filter((visit) => visit.status === "SENT").length,
    }),
    [visits],
  );

  const categories: {
    type: ServiceType;
    title: string;
    icon: typeof FlaskConical;
  }[] = [
    { type: "LABORATORY", title: "Xét nghiệm", icon: FlaskConical },
    { type: "IMAGING", title: "Chẩn đoán hình ảnh", icon: ScanLine },
  ];

  return (
    <>
      <PageHeader
        title="Chỉ định cận lâm sàng"
        description="Thu tiền theo lượt khám. Sau khi thanh toán, hệ thống tự xếp bệnh nhân vào phòng dịch vụ phù hợp khi có kỹ thuật viên trực."
        actions={
          <RefreshButton
            loading={pending}
            onClick={() => void action(() => reload())}
          />
        }
      />

      {error && (
        <p role="alert" className="mb-4 text-destructive">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="mb-4 text-success">
          {notice}
        </p>
      )}

      <section
        aria-label="Tổng quan lượt khám"
        className="mb-4 grid grid-cols-3 divide-x rounded-lg border bg-card"
      >
        {[
          {
            key: "PAYMENT" as const,
            label: "Chờ thu tiền",
            count: globalCounts?.payment ?? counts.PAYMENT,
            color: "text-warning",
          },
          {
            key: "DISPATCH" as const,
            label: "Chờ điều phối",
            count: globalCounts?.dispatch ?? counts.DISPATCH,
            color: "text-primary",
          },
          {
            key: "SENT" as const,
            label: "Đã điều phối",
            count: globalCounts?.sent ?? counts.SENT,
            color: "text-success",
          },
        ].map((item) => (
          <div key={item.key} className="min-w-0 px-3 py-3 sm:px-5">
            <p className="truncate text-sm text-muted-foreground">
              {item.label}
            </p>
            <p
              className={
                "mt-1 text-2xl font-semibold tabular-nums " + item.color
              }
            >
              {item.count}
              <span className="ml-1 text-xs font-normal text-muted-foreground">
                lượt
              </span>
            </p>
          </div>
        ))}
      </section>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Lọc trạng thái lượt khám"
          className="flex max-w-full flex-wrap gap-1"
        >
          {[
            { key: "ALL" as const, label: "Tất cả", count: visits.length },
            {
              key: "PAYMENT" as const,
              label: "Chờ thu tiền",
              count: counts.PAYMENT,
            },
            {
              key: "DISPATCH" as const,
              label: "Chờ điều phối",
              count: counts.DISPATCH,
            },
            { key: "SENT" as const, label: "Đã gửi", count: counts.SENT },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              aria-pressed={statusFilter === tab.key}
              onClick={() => setStatusFilter(tab.key)}
              className={
                "rounded-md px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring " +
                "motion-reduce:transition-none " +
                (statusFilter === tab.key
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground")
              }
            >
              {tab.label}
              <span className="ml-1.5 tabular-nums opacity-75">
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        <label className="relative w-full sm:max-w-xs">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Tìm trong trang này"
            aria-label="Tìm bệnh nhân hoặc mã lượt khám"
            className="h-9 pl-9"
          />
        </label>
      </div>

      {loading && rounds.length === 0 ? (
        <div className="grid gap-4 xl:grid-cols-2">
          <section
            aria-label="Đang tải danh sách lượt khám"
            className="space-y-3 rounded-lg border bg-card p-4"
          >
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </section>
          <Skeleton className="min-h-72 rounded-lg" />
        </div>
      ) : rounds.length === 0 && !error ? (
        <div className="rounded-lg border bg-card px-5 py-10 text-center">
          <h2 className="font-semibold">Chưa có chỉ định cần điều phối</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Các chỉ định của lượt khám sẽ xuất hiện tại đây.
          </p>
        </div>
      ) : (
        <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <section
            aria-label="Danh sách lượt khám"
            className="min-w-0 overflow-hidden rounded-lg border bg-card"
          >
            <div className="border-b px-4 py-3">
              <h2 className="font-semibold">Lượt khám</h2>
              <p className="text-sm text-muted-foreground">
                {filteredVisits.length} lượt trong trang này
              </p>
            </div>
            <Table className="min-w-[42rem]">
              <TableHeader className="bg-muted/50">
                <TableRow>
                  <TableHead>Bệnh nhân</TableHead>
                  <TableHead>Chỉ định</TableHead>
                  <TableHead className="text-right">Còn phải thu</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead>
                    <span className="sr-only">Thao tác</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredVisits.map((visit) => {
                  const presentation = statusPresentation[visit.status];
                  const isSelected = selectedVisit?.visitId === visit.visitId;
                  return (
                    <TableRow
                      key={visit.visitId}
                      aria-selected={isSelected}
                      className={isSelected ? "bg-muted/60" : ""}
                    >
                      <TableCell>
                        <button
                          type="button"
                          className="min-w-32 text-left focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          aria-pressed={isSelected}
                          onClick={() => setSelectedVisitId(visit.visitId)}
                        >
                          <span className="block font-medium">
                            {visit.patientName}
                          </span>
                          <span className="mt-0.5 block text-xs text-muted-foreground">
                            {formatVisitDisplayId(visit.visitId)} ·{" "}
                            {formatOrderTime(visit.orderedAt)}
                          </span>
                        </button>
                      </TableCell>
                      <TableCell>
                        <span className="font-medium tabular-nums">
                          {visit.activeEntries.length}
                        </span>{" "}
                        dịch vụ
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {money(visit.amountDue)}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="secondary"
                          className={presentation.className}
                        >
                          {presentation.label}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant={isSelected ? "secondary" : "outline"}
                          size="sm"
                          aria-label={
                            "Xử lý lượt khám của " + visit.patientName
                          }
                          onClick={() => setSelectedVisitId(visit.visitId)}
                        >
                          Xử lý
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {filteredVisits.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="h-24 text-center">
                      Không tìm thấy lượt khám phù hợp.
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </section>

          <section
            aria-labelledby="clinical-visit-detail-title"
            className="min-w-0 rounded-lg border bg-card"
          >
            {selectedVisit ? (
              <>
                <header className="border-b px-4 py-4 sm:px-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2
                        id="clinical-visit-detail-title"
                        className="text-lg font-semibold"
                      >
                        {selectedVisit.patientName}
                      </h2>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Lượt khám {formatVisitDisplayId(selectedVisit.visitId)}
                      </p>
                    </div>
                    <Badge
                      variant="secondary"
                      className={
                        statusPresentation[selectedVisit.status].className
                      }
                    >
                      {statusPresentation[selectedVisit.status].label}
                    </Badge>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
                    <span>{selectedVisit.rounds.length} đợt chỉ định</span>
                    <span>{selectedVisit.activeEntries.length} dịch vụ</span>
                    <span>Tổng giá trị {money(selectedVisit.amount)}</span>
                  </div>
                </header>

                <div className="space-y-5 px-4 py-4 sm:px-5">
                  {categories.map((category) => {
                    const Icon = category.icon;
                    const entries = selectedVisit.entries.filter(
                      ({ order }) => order.serviceType === category.type,
                    );
                    if (entries.length === 0) return null;
                    const actionable = selectedVisit.pendingDispatch.filter(
                      ({ order }) => order.serviceType === category.type,
                    );
                    const sharedRooms = commonRoomsFor(actionable, roomOptions);
                    const sharedRoomId =
                      actionable.length > 0 &&
                      actionable.every(
                        ({ order }) =>
                          selectedRooms[order.orderId] ===
                          selectedRooms[actionable[0].order.orderId],
                      )
                        ? (selectedRooms[actionable[0].order.orderId] ?? "")
                        : "";
                    const groupKey = roomChoiceKey(
                      selectedVisit.visitId,
                      category.type,
                    );
                    const useIndividualRoomChoice =
                      individualRoomChoice[groupKey] === true;
                    const roomLabel =
                      category.type === "LABORATORY"
                        ? "Phòng xét nghiệm"
                        : "Phòng chẩn đoán hình ảnh";

                    return (
                      <section
                        key={category.type}
                        aria-label={category.title}
                        className="min-w-0"
                      >
                        <div className="mb-2 flex items-center justify-between border-b pb-2">
                          <h3 className="flex items-center gap-2 font-semibold">
                            <Icon
                              aria-hidden="true"
                              className="size-4 text-primary"
                            />
                            {category.title}
                          </h3>
                          <span className="text-sm text-muted-foreground">
                            {
                              entries.filter(
                                ({ order }) =>
                                  order.orderStatus !== "CANCELLED",
                              ).length
                            }{" "}
                            dịch vụ
                          </span>
                        </div>

                        {actionable.length > 0 && sharedRooms.length > 0 ? (
                          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/50 p-3">
                            {useIndividualRoomChoice ? (
                              <p className="text-sm text-muted-foreground">
                                Chọn phòng riêng cho từng dịch vụ bên dưới.
                              </p>
                            ) : sharedRooms.length === 1 ? (
                              <p className="text-sm">
                                {roomLabel} đề xuất:{" "}
                                <span className="font-medium">
                                  {sharedRooms[0].roomCode} ·{" "}
                                  {sharedRooms[0].displayLabel}
                                </span>
                              </p>
                            ) : (
                              <label className="min-w-48 flex-1 text-sm font-medium">
                                {roomLabel} cho {actionable.length} chỉ định
                                <select
                                  aria-label={
                                    roomLabel + " cho tất cả chỉ định"
                                  }
                                  className="mt-1 block h-9 w-full rounded-md border border-input bg-background px-3 font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                  value={sharedRoomId}
                                  disabled={pending}
                                  onChange={(event) =>
                                    selectGroupRoom(
                                      selectedVisit,
                                      category.type,
                                      event.target.value,
                                    )
                                  }
                                >
                                  <option value="">Chọn phòng phù hợp</option>
                                  {sharedRooms.map((room) => (
                                    <option
                                      key={room.roomId}
                                      value={room.roomId}
                                    >
                                      {room.roomCode} · {room.displayLabel}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            )}
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={pending}
                              onClick={() => {
                                const nextIndividualChoice =
                                  !useIndividualRoomChoice;
                                if (!nextIndividualChoice) {
                                  const roomId =
                                    sharedRooms.length === 1
                                      ? sharedRooms[0].roomId
                                      : sharedRoomId;
                                  if (roomId) {
                                    selectGroupRoom(
                                      selectedVisit,
                                      category.type,
                                      roomId,
                                    );
                                  }
                                }
                                setIndividualRoomChoice((current) => ({
                                  ...current,
                                  [groupKey]: nextIndividualChoice,
                                }));
                              }}
                            >
                              {useIndividualRoomChoice
                                ? "Dùng một phòng chung"
                                : "Chọn phòng riêng"}
                            </Button>
                          </div>
                        ) : null}

                        <ul className="divide-y">
                          {entries.map(({ round, order }) => {
                            const cancelled = order.orderStatus === "CANCELLED";
                            const assigned = isOrderDispatched(order);
                            const waitingPayment =
                              !cancelled && order.paymentStatus !== "PAID";
                            const awaitingDispatch =
                              !cancelled &&
                              order.paymentStatus === "PAID" &&
                              order.orderStatus === "ORDERED" &&
                              !assigned;
                            const activeProcessing =
                              !cancelled && order.orderStatus !== "ORDERED";
                            const options = roomOptions[order.orderId] ?? [];
                            const showIndividualRoom =
                              awaitingDispatch &&
                              (sharedRooms.length === 0 ||
                                useIndividualRoomChoice);
                            const roomId =
                              order.serviceType === "IMAGING"
                                ? order.diagnostic?.roomId
                                : order.laboratoryAssignment?.roomId;
                            const room = roomId
                              ? options.find(
                                  (option) => option.roomId === roomId,
                                )
                              : null;
                            const roomName =
                              order.diagnostic?.displayLabel ??
                              order.diagnostic?.roomCode ??
                              room?.displayLabel ??
                              room?.roomCode ??
                              null;
                            const itemStatus = cancelled
                              ? "Đã hủy"
                              : waitingPayment
                                ? "Chờ thanh toán"
                                : assigned
                                  ? "Đã điều phối"
                                  : activeProcessing
                                    ? "Đang thực hiện"
                                    : "Chờ điều phối";
                            const itemStatusClass = cancelled
                              ? "bg-muted text-muted-foreground"
                              : waitingPayment
                                ? "bg-warning-soft text-warning"
                                : assigned
                                  ? "bg-success-soft text-success"
                                  : activeProcessing
                                    ? "bg-muted text-muted-foreground"
                                    : "bg-secondary text-secondary-foreground";

                            return (
                              <li
                                key={order.orderId}
                                className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 py-3"
                              >
                                <div className="min-w-0">
                                  <p
                                    className={
                                      "truncate font-medium " +
                                      (cancelled
                                        ? "text-muted-foreground line-through"
                                        : "")
                                    }
                                  >
                                    {order.serviceName}
                                  </p>
                                  <div className="mt-1 flex flex-wrap items-center gap-2">
                                    <span className="text-xs text-muted-foreground">
                                      Đợt #{round.roundNumber}
                                    </span>
                                    <Badge
                                      variant="secondary"
                                      className={itemStatusClass}
                                    >
                                      {itemStatus}
                                    </Badge>
                                  </div>
                                  {assigned && roomName ? (
                                    <p className="mt-1 text-xs text-muted-foreground">
                                      Phòng: {roomName}
                                    </p>
                                  ) : null}
                                  {showIndividualRoom ? (
                                    options.length > 0 ? (
                                      <label className="mt-2 block max-w-xs text-xs text-muted-foreground">
                                        Phòng thực hiện
                                        <select
                                          aria-label={
                                            "Phòng thực hiện · " +
                                            order.serviceName
                                          }
                                          className="mt-1 block h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                          value={
                                            selectedRooms[order.orderId] ?? ""
                                          }
                                          disabled={pending}
                                          onChange={(event) =>
                                            setSelectedRooms((current) => ({
                                              ...current,
                                              [order.orderId]:
                                                event.target.value,
                                            }))
                                          }
                                        >
                                          <option value="">Chọn phòng</option>
                                          {options.map((option) => (
                                            <option
                                              key={option.roomId}
                                              value={option.roomId}
                                            >
                                              {option.roomCode} ·{" "}
                                              {option.displayLabel}
                                            </option>
                                          ))}
                                        </select>
                                      </label>
                                    ) : (
                                      <p className="mt-1 text-xs text-destructive">
                                        Không có phòng phù hợp để điều phối.
                                      </p>
                                    )
                                  ) : null}
                                  {awaitingDispatch &&
                                  sharedRooms.length > 0 &&
                                  sharedRoomId &&
                                  !useIndividualRoomChoice ? (
                                    <p className="mt-1 text-xs text-muted-foreground">
                                      Dùng phòng đã chọn cho nhóm dịch vụ.
                                    </p>
                                  ) : null}
                                  {order.serviceType === "IMAGING" &&
                                    order.diagnostic?.status === "PENDING" &&
                                    order.diagnostic.roomId &&
                                    order.orderStatus === "ORDERED" && (
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        className="mt-2"
                                        disabled={pending}
                                        onClick={() =>
                                          setMoving({
                                            orderId: order.orderId,
                                            serviceName: order.serviceName,
                                            roomId: order.diagnostic!.roomId!,
                                            serviceType: "IMAGING",
                                          })
                                        }
                                      >
                                        Đổi phòng
                                      </Button>
                                    )}
                                  {order.serviceType === "LABORATORY" &&
                                    order.laboratoryAssignment?.status ===
                                      "ASSIGNED" &&
                                    order.laboratoryAssignment.roomId &&
                                    order.orderStatus === "ORDERED" && (
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        className="mt-2"
                                        disabled={pending}
                                        onClick={() =>
                                          setMoving({
                                            orderId: order.orderId,
                                            serviceName: order.serviceName,
                                            roomId:
                                              order.laboratoryAssignment!
                                                .roomId!,
                                            serviceType: "LABORATORY",
                                          })
                                        }
                                      >
                                        Đổi phòng
                                      </Button>
                                    )}
                                </div>
                                <span className="whitespace-nowrap pt-0.5 text-sm font-medium tabular-nums">
                                  {money(order.priceSnapshot)}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      </section>
                    );
                  })}
                  {selectedVisit.entries.length === 0 ? (
                    <p className="py-4 text-sm text-muted-foreground">
                      Lượt khám chưa có dịch vụ cận lâm sàng.
                    </p>
                  ) : null}
                </div>
              </>
            ) : (
              <div className="flex min-h-64 items-center justify-center px-5 text-center text-sm text-muted-foreground">
                Chọn một lượt khám để xem các chỉ định.
              </div>
            )}
          </section>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Trang {page + 1}. Thống kê phía trên tính trên toàn bộ lượt khám; lọc
          và tìm kiếm tính trên trang này.
        </p>
        <div className="flex gap-2">
          <Button
            variant="outline"
            disabled={page === 0 || pending}
            onClick={() => {
              setLoading(true);
              setPage(page - 1);
            }}
          >
            Trang trước
          </Button>
          <Button
            variant="outline"
            disabled={!hasMore || pending}
            onClick={() => {
              setLoading(true);
              setPage(page + 1);
            }}
          >
            Trang sau
          </Button>
        </div>
      </div>

      {selectedVisit ? (
        <div className="sticky bottom-0 z-10 mt-4 border-t bg-background/95 py-3 backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm text-muted-foreground">Còn phải thu</p>
              <p className="text-xl font-semibold tabular-nums">
                {money(selectedVisit.amountDue)}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {selectedVisit.amountDue > 0 ? (
                <Button
                  disabled={pending || loading}
                  onClick={() => void openVisitPayment(selectedVisit.visitId)}
                >
                  <Wallet aria-hidden="true" />
                  {pending ? "Đang mở..." : "Thu tiền"}
                </Button>
              ) : null}
              {selectedVisit.pendingDispatch.length > 0 ? (
                <Button
                  variant={selectedVisit.amountDue > 0 ? "outline" : "default"}
                  disabled={
                    pending ||
                    loading ||
                    selectedVisit.pendingDispatch.some(
                      ({ order }) =>
                        !selectedRooms[order.orderId] ||
                        !(roomOptions[order.orderId] ?? []).some(
                          (room) =>
                            room.roomId === selectedRooms[order.orderId],
                        ),
                    )
                  }
                  onClick={() =>
                    setConfirmingDispatchVisitId(selectedVisit.visitId)
                  }
                >
                  {pending
                    ? "Đang gửi..."
                    : "Gửi tất cả chỉ định (" +
                      selectedVisit.pendingDispatch.length +
                      ")"}
                </Button>
              ) : null}
              {selectedVisit.amountDue === 0 &&
              selectedVisit.pendingDispatch.length === 0 ? (
                <span className="self-center text-sm text-muted-foreground">
                  Không có thao tác cần xử lý.
                </span>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {moving && (
        <ServiceOrderRoomTransferDialog
          orderId={moving.orderId}
          serviceName={moving.serviceName}
          currentRoomId={moving.roomId}
          serviceType={moving.serviceType}
          onClose={() => setMoving(null)}
          onSaved={() => {
            setMoving(null);
            void action(() => reload());
          }}
          onFailed={() => void action(() => reload())}
        />
      )}
      <Dialog
        open={Boolean(confirmingVisit)}
        onOpenChange={(open) => {
          if (!open) setConfirmingDispatchVisitId(null);
        }}
      >
        {confirmingVisit ? (
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Xác nhận điều phối cận lâm sàng</DialogTitle>
              <DialogDescription>
                {confirmingVisit.patientName} ·{" "}
                {confirmingVisit.pendingDispatch.length} chỉ định đã thanh toán
              </DialogDescription>
            </DialogHeader>
            <ul className="max-h-64 divide-y overflow-y-auto rounded-md border px-3">
              {confirmationRoomGroups.map((group) => (
                <li
                  key={group.roomId}
                  className="flex items-start justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <p className="font-medium">{group.roomLabel}</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {group.entries
                        .map(({ order }) => order.serviceName)
                        .join(", ")}
                    </p>
                  </div>
                  <span className="shrink-0 text-sm text-success">
                    {group.entries.length} chỉ định
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-sm text-success">
              Tất cả chỉ định trong danh sách đã được thanh toán.
            </p>
            <DialogFooter>
              <Button
                variant="outline"
                disabled={pending}
                onClick={() => setConfirmingDispatchVisitId(null)}
              >
                Quay lại
              </Button>
              <Button
                disabled={pending}
                onClick={() => {
                  const visitToDispatch = confirmingVisit;
                  setConfirmingDispatchVisitId(null);
                  void dispatchVisit(visitToDispatch);
                }}
              >
                {pending
                  ? "Đang gửi..."
                  : "Xác nhận gửi " +
                    confirmingVisit.pendingDispatch.length +
                    " chỉ định"}
              </Button>
            </DialogFooter>
          </DialogContent>
        ) : null}
      </Dialog>
      {visitPayment && (
        <CounterPaymentForm
          key={visitPayment.visitId}
          invoice={visitPayment.invoice}
          clinicalVisitId={visitPayment.visitId}
          blockedReason={visitPayment.blockedReason}
          initialQrAttempt={visitPayment.resumableAttempt}
          initialSelectedItemIds={visitPayment.resumableItemIds}
          renewQrIdempotencyKey={!visitPayment.resumableAttempt}
          emptyMessage="Không có chỉ định nào cần thu trong lượt khám này."
          title="Thanh toán tổng chỉ định"
          description="Tổng tiền các chỉ định chưa thanh toán trong lượt khám, liệt kê từng dịch vụ."
          note="Sau khi thu, hệ thống tự chọn phòng và cấp số thứ tự cho dịch vụ đầu tiên."
          onClose={() => setVisitPayment(null)}
          onPaid={async (paymentId) => {
            await reload();
            setVisitPayment(null);
            setReceiptId(paymentId);
          }}
        />
      )}
      {receiptId ? (
        <PaymentReceiptDialog
          paymentId={receiptId}
          onClose={() => setReceiptId(null)}
        />
      ) : null}
    </>
  );
}
