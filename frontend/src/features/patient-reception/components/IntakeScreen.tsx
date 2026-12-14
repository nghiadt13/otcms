"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { UserRoundPlus } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { RefreshButton } from "@/components/RefreshButton";
import { TableFrame } from "@/components/admin/TableFrame";
import { TablePagination } from "@/components/admin/TablePagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ApiError } from "@/lib/api/apiError";
import {
  getClinicalVisitOrderPaymentItems,
  type BillingInvoice,
  type ClinicalVisitOrderPaymentItems,
  type PayOsPaymentAttempt,
} from "@/lib/api/billingApi";
import { formatVisitDisplayId } from "@/lib/format/visitDisplayId";
import { messageFromError } from "@/lib/messages/appMessages";
import {
  callCounterTicket,
  claimNextReceptionAppointment,
  claimReceptionAppointment,
  completeCounterTicket,
  getCounterTicketDispatchTarget,
  getReceptionCounterClaimsState,
  issueWalkInCounterTicketManual,
  listClinicalOrderingRounds,
  listReceptionAppointments,
  listReceptionArrivals,
  listReceptionCounterQueue,
  markCounterTicketAbsent,
  recallCounterTicket,
  releaseReceptionAppointmentClaim,
  type ClinicalOrderingRound,
  type CounterTicketItem,
  type ReceptionAppointment,
  type ReceptionArrival,
  type ReceptionCounterClaim,
} from "../api/receptionLiveApi";
import {
  DAILY_RECEPTION_STATUSES,
  effectiveReceptionStatus,
  receptionStatusValue,
} from "../schema/intakeAppointmentStatus";
import { CheckInDialog } from "./CheckInDialog";
import { CounterPaymentForm } from "./CounterPaymentForm";
import { IntakeAppointmentDetail } from "./IntakeAppointmentDetail";
import { PaymentReceiptDialog } from "./PaymentReceiptDialog";
import { ReceptionArrivalQr } from "./ReceptionArrivalQr";
import {
  ReceptionCounterBar,
  type IntakeLaneFilter,
} from "./ReceptionCounterBar";
import {
  dateText,
  FormModal,
  money,
  PatientName,
  RouteLink,
  Status,
  TextField,
  timeText,
  SEARCH_MAX_LENGTH,
} from "./ReceptionUi";

const CHECKED_IN_STATUSES = new Set(["CHECKED_IN", "IN_PROGRESS", "COMPLETED"]);
const INTAKE_PAGE_SIZE = 5;

type CheckInTarget = {
  patientId?: string;
  appointmentId?: string;
  patientCode?: string | null;
  counterEntryId?: string;
  initialSearch?: string;
  notice?: string;
};

type CashClinicalVisit = {
  visitId: string;
  patientProfileId: string;
  patientName: string;
  queuedAt: string;
  queuedAtMs: number;
  unpaidOrderCount: number;
  amountDue: number;
  serviceSummary: string;
};

type UnifiedCounterItem =
  | {
      kind: "WALK_IN";
      targetId: string;
      hasActiveQueueTime: true;
      queuedAtMs: number;
      fixedQueueNumber: number;
      ticket: CounterTicketItem;
    }
  | {
      kind: "UNPAID_APPOINTMENT";
      targetId: string;
      hasActiveQueueTime: boolean;
      queuedAtMs: number;
      fixedQueueNumber: number | null;
      ticket: CounterTicketItem | null;
      appointment: ReceptionAppointment;
    }
  | {
      kind: "CASH_CLINICAL_ORDER";
      targetId: string;
      hasActiveQueueTime: true;
      queuedAtMs: number;
      fixedQueueNumber: number | null;
      ticket: CounterTicketItem | null;
      clinical: CashClinicalVisit;
    };

type VisitCashPaymentModal = {
  visitId: string;
  counterEntryId?: string | null;
  patientName: string;
  invoice: BillingInvoice;
  blockedReason: string | null;
  resumableAttempt: PayOsPaymentAttempt | null;
  resumableItemIds: string[];
};

function renderQueueStatusBadge(status?: CounterTicketItem["status"] | null) {
  if (status === "ABSENT") {
    return <Badge variant="destructive">Vắng mặt</Badge>;
  }
  if (status === "CALLED") {
    return <Badge variant="default">Đang gọi</Badge>;
  }
  return <Badge variant="secondary">Đang chờ gọi</Badge>;
}

function buildCashClinicalVisits(
  rounds: ClinicalOrderingRound[],
): CashClinicalVisit[] {
  const byVisit = new Map<string, ClinicalOrderingRound[]>();
  for (const round of rounds) {
    const list = byVisit.get(round.visitId) ?? [];
    list.push(round);
    byVisit.set(round.visitId, list);
  }
  const entries: CashClinicalVisit[] = [];
  for (const [visitId, visitRounds] of byVisit.entries()) {
    const unpaidOrders = visitRounds.flatMap((round) =>
      round.orders.filter(
        (order) =>
          order.orderStatus !== "CANCELLED" && order.paymentStatus !== "PAID",
      ),
    );
    if (unpaidOrders.length === 0) continue;

    // Chỉ xếp số thứ tự ở quầy lễ tân khi bác sĩ đã bấm xác nhận "Ra quầy trả tiền mặt".
    const queuedTimestamps = visitRounds
      .filter((round) =>
        round.orders.some(
          (order) =>
            order.orderStatus !== "CANCELLED" && order.paymentStatus !== "PAID",
        ),
      )
      .map((round) => round.cashCounterQueuedAt)
      .filter((value): value is string => Boolean(value))
      .map((iso) => ({ iso, ms: Date.parse(iso) }))
      .filter((entry) => Number.isFinite(entry.ms))
      .sort((a, b) => a.ms - b.ms);

    if (queuedTimestamps.length === 0) continue;

    const first = visitRounds[0];
    const names = unpaidOrders.map((order) => order.serviceName);
    const serviceSummary =
      names.length <= 2
        ? names.join(", ")
        : `${names.slice(0, 2).join(", ")} +${names.length - 2}`;

    entries.push({
      visitId,
      patientProfileId: first.patientProfileId,
      patientName: first.patientName ?? "Chưa có tên bệnh nhân",
      queuedAt: queuedTimestamps[0].iso,
      queuedAtMs: queuedTimestamps[0].ms,
      unpaidOrderCount: unpaidOrders.length,
      amountDue: unpaidOrders.reduce(
        (sum, order) => sum + (order.priceSnapshot ?? 0),
        0,
      ),
      serviceSummary,
    });
  }
  return entries;
}

/** Màn tiếp nhận hôm nay: 1 luồng gộp FIFO (Chưa TT phí khám + Thu phí chỉ định tiền mặt) & tab phụ hỗ trợ. */
export function IntakeScreen() {
  const params = useSearchParams();
  const [search, setSearch] = useState("");
  const [laneFilter, setLaneFilter] = useState<IntakeLaneFilter>("QUEUE");
  const [page, setPage] = useState(0);
  const [appointments, setAppointments] = useState<ReceptionAppointment[]>([]);
  const [arrivals, setArrivals] = useState<ReceptionArrival[]>([]);
  const [clinicalRounds, setClinicalRounds] = useState<ClinicalOrderingRound[]>(
    [],
  );
  const [counterTickets, setCounterTickets] = useState<CounterTicketItem[]>([]);
  const [counterTotalElements, setCounterTotalElements] = useState(0);
  const [counterTotalPages, setCounterTotalPages] = useState(1);
  const [manualWalkInOpen, setManualWalkInOpen] = useState(false);
  const [manualWalkInName, setManualWalkInName] = useState("");
  const [manualWalkInPhone, setManualWalkInPhone] = useState("");
  const [manualWalkInServiceType, setManualWalkInServiceType] = useState<
    "BOOKING" | "APPOINTMENT_PAYMENT" | "CLINICAL_ORDER_PAYMENT"
  >("BOOKING");
  const [issuingWalkIn, setIssuingWalkIn] = useState(false);
  const [currentAccountId, setCurrentAccountId] = useState<string>("");
  const [assignedCounterLabel, setAssignedCounterLabel] = useState<
    string | null
  >(null);
  const [activeClaims, setActiveClaims] = useState<ReceptionCounterClaim[]>([]);
  const [claiming, setClaiming] = useState(false);
  const [claimNotice, setClaimNotice] = useState("");
  const [checkIn, setCheckIn] = useState<CheckInTarget | null>(
    params.get("patientId") || params.get("appointmentId")
      ? {
          patientId: params.get("patientId") ?? undefined,
          appointmentId: params.get("appointmentId") ?? undefined,
        }
      : null,
  );
  const [cashPayment, setCashPayment] = useState<VisitCashPaymentModal | null>(
    null,
  );
  const [receiptPaymentId, setReceiptPaymentId] = useState<string | null>(null);
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date());
  const [error, setError] = useState("");
  const [qrOpen, setQrOpen] = useState(false);
  const [detail, setDetail] = useState<ReceptionAppointment | null>(null);

  const reload = useCallback(async () => {
    const [
      appointmentsResult,
      arrivalsResult,
      clinicalResult,
      counterStateResult,
      counterQueueResult,
    ] = await Promise.allSettled([
      listReceptionAppointments({ from: today, to: today }),
      listReceptionArrivals({ date: today }),
      listClinicalOrderingRounds(0, undefined, 50),
      getReceptionCounterClaimsState(),
      listReceptionCounterQueue({
        page,
        size: INTAKE_PAGE_SIZE,
        search,
      }),
    ]);
    if (appointmentsResult.status === "fulfilled")
      setAppointments(appointmentsResult.value.items);
    if (arrivalsResult.status === "fulfilled")
      setArrivals(arrivalsResult.value.items);
    if (clinicalResult.status === "fulfilled")
      setClinicalRounds(clinicalResult.value.items);
    if (counterStateResult.status === "fulfilled") {
      const state = counterStateResult.value;
      setCurrentAccountId(state.currentAccountId);
      setAssignedCounterLabel(state.assignedCounterLabel);
      setActiveClaims(state.claims);
    }
    if (counterQueueResult.status === "fulfilled") {
      setCounterTickets(counterQueueResult.value.items);
      setCounterTotalElements(counterQueueResult.value.totalElements);
      setCounterTotalPages(Math.max(1, counterQueueResult.value.totalPages));
    }
    const failed = [appointmentsResult, arrivalsResult].find(
      (result): result is PromiseRejectedResult => result.status === "rejected",
    );
    setError(failed ? messageFromError(failed.reason) : "");
  }, [today, page, search]);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => void reload(), 0);
    const interval = window.setInterval(() => void reload(), 10_000);
    return () => {
      window.clearTimeout(initialLoad);
      window.clearInterval(interval);
    };
  }, [reload]);

  const arrivalTimeByAppointmentId = new Map<string, number>();
  for (const arrival of arrivals) {
    const timestamp = Date.parse(arrival.arrivedAt);
    if (Number.isFinite(timestamp)) {
      const existing = arrivalTimeByAppointmentId.get(arrival.appointmentId);
      if (existing === undefined || timestamp < existing) {
        arrivalTimeByAppointmentId.set(arrival.appointmentId, timestamp);
      }
    }
  }

  const orderedAppointments = [...appointments].sort((a, b) => {
    const aArrived = arrivalTimeByAppointmentId.get(a.id);
    const bArrived = arrivalTimeByAppointmentId.get(b.id);
    if (
      aArrived !== undefined &&
      bArrived !== undefined &&
      aArrived !== bArrived
    ) {
      return aArrived - bArrived;
    }
    if (aArrived !== undefined && bArrived === undefined) return -1;
    if (aArrived === undefined && bArrived !== undefined) return 1;
    const startDiff = Date.parse(a.startTime) - Date.parse(b.startTime);
    if (Number.isFinite(startDiff) && startDiff !== 0) return startDiff;
    return a.id.localeCompare(b.id);
  });

  const pendingCheckIn = orderedAppointments.filter(
    (appointment) =>
      effectiveReceptionStatus(
        appointment.status,
        appointment.startTime,
        appointment.examFeePaid,
      ) === "CONFIRMED",
  );
  const unpaidAppointments = pendingCheckIn.filter(
    (appointment) => appointment.examFeePaid !== true,
  );
  const checkedInItems = orderedAppointments.filter((appointment) =>
    CHECKED_IN_STATUSES.has(
      effectiveReceptionStatus(
        appointment.status,
        appointment.startTime,
        appointment.examFeePaid,
      ),
    ),
  );

  const cashClinicalVisits = buildCashClinicalVisits(clinicalRounds);

  const activeCounterTickets = counterTickets.filter(
    (ticket) => ticket.status !== "LEFT_RECEPTION",
  );
  const walkInTickets = activeCounterTickets.filter(
    (ticket) => ticket.kind === "WALK_IN",
  );
  const ticketByAppointmentId = new Map<string, CounterTicketItem>();
  const ticketByVisitId = new Map<string, CounterTicketItem>();
  for (const ticket of activeCounterTickets) {
    if (ticket.appointmentId) {
      ticketByAppointmentId.set(ticket.appointmentId, ticket);
    }
    if (ticket.kind === "CASH_CLINICAL_ORDER" && ticket.visitId) {
      const existing = ticketByVisitId.get(ticket.visitId);
      if (!existing || ticket.queueNumber < existing.queueNumber) {
        ticketByVisitId.set(ticket.visitId, ticket);
      }
    }
  }

  // Luồng gộp FIFO duy nhất: Walk-in + Đặt lịch chưa thanh toán + Thu phí chỉ định tiền mặt.
  // Ưu tiên sắp xếp theo số thứ tự cố định trong ngày (1, 2, 3...) nếu đã được cấp số.
  const unifiedQueue: UnifiedCounterItem[] = [
    ...walkInTickets.map((ticket): UnifiedCounterItem => {
      const ms = Date.parse(ticket.arrivedAt);
      return {
        kind: "WALK_IN",
        targetId: ticket.entryId,
        hasActiveQueueTime: true,
        queuedAtMs: Number.isFinite(ms) ? ms : Number.MAX_SAFE_INTEGER,
        fixedQueueNumber: ticket.queueNumber,
        ticket,
      };
    }),
    ...unpaidAppointments.map((appointment): UnifiedCounterItem => {
      const ticket = ticketByAppointmentId.get(appointment.id) ?? null;
      const arrivedMs = arrivalTimeByAppointmentId.get(appointment.id);
      const startMs = Date.parse(appointment.startTime);
      return {
        kind: "UNPAID_APPOINTMENT",
        targetId: appointment.id,
        hasActiveQueueTime: ticket !== null || arrivedMs !== undefined,
        queuedAtMs:
          arrivedMs !== undefined
            ? arrivedMs
            : Number.isFinite(startMs)
              ? startMs
              : Number.MAX_SAFE_INTEGER,
        fixedQueueNumber: ticket?.queueNumber ?? null,
        ticket,
        appointment,
      };
    }),
    ...cashClinicalVisits.map((clinical): UnifiedCounterItem => {
      const ticket = ticketByVisitId.get(clinical.visitId) ?? null;
      return {
        kind: "CASH_CLINICAL_ORDER",
        targetId: clinical.visitId,
        hasActiveQueueTime: true,
        queuedAtMs: clinical.queuedAtMs,
        fixedQueueNumber: ticket?.queueNumber ?? null,
        ticket,
        clinical,
      };
    }),
  ].sort((a, b) => {
    if (a.fixedQueueNumber !== null && b.fixedQueueNumber !== null) {
      return a.fixedQueueNumber - b.fixedQueueNumber;
    }
    if (a.fixedQueueNumber !== null) return -1;
    if (b.fixedQueueNumber !== null) return 1;
    if (a.hasActiveQueueTime !== b.hasActiveQueueTime) {
      return a.hasActiveQueueTime ? -1 : 1;
    }
    if (a.queuedAtMs !== b.queuedAtMs) {
      return a.queuedAtMs - b.queuedAtMs;
    }
    return a.targetId.localeCompare(b.targetId);
  });

  const queuedAppointmentsCount = unifiedQueue.filter(
    (entry) =>
      entry.kind === "UNPAID_APPOINTMENT" && entry.fixedQueueNumber !== null,
  ).length;
  const queuedCashClinicalCount = unifiedQueue.filter(
    (entry) =>
      entry.kind === "CASH_CLINICAL_ORDER" && entry.fixedQueueNumber !== null,
  ).length;

  const normalizedSearch = search.trim().toLocaleLowerCase();
  const matchesSearch = (values: (string | null | undefined)[]) =>
    !normalizedSearch ||
    values
      .filter((value): value is string => Boolean(value))
      .some((value) => value.toLocaleLowerCase().includes(normalizedSearch));

  const visibleQueue = unifiedQueue
    .filter((entry) => entry.fixedQueueNumber !== null)
    .map((entry) => ({ entry, queueNumber: entry.fixedQueueNumber }))
    .filter(({ entry }) =>
      entry.kind === "WALK_IN"
        ? matchesSearch([
            String(entry.ticket.queueNumber),
            entry.ticket.displayName,
            "walk-in",
          ])
        : entry.kind === "UNPAID_APPOINTMENT"
          ? matchesSearch([
              entry.appointment.patientName,
              entry.appointment.patientProfileId,
              entry.appointment.patientCode,
              entry.fixedQueueNumber !== null
                ? String(entry.fixedQueueNumber)
                : null,
            ])
          : matchesSearch([
              entry.clinical.patientName,
              entry.clinical.patientProfileId,
              entry.clinical.visitId,
              entry.fixedQueueNumber !== null
                ? String(entry.fixedQueueNumber)
                : null,
            ]),
    );

  const visibleSecondaryAppointments = checkedInItems.filter((item) =>
    matchesSearch([item.patientName, item.patientProfileId, item.patientCode]),
  );

  const queueTotalItems = Math.max(counterTotalElements, visibleQueue.length);
  const queueTotalPages =
    counterTotalElements > visibleQueue.length
      ? counterTotalPages
      : Math.max(1, Math.ceil(visibleQueue.length / INTAKE_PAGE_SIZE));
  const secondaryTotalPages = Math.max(
    1,
    Math.ceil(visibleSecondaryAppointments.length / INTAKE_PAGE_SIZE),
  );
  const activeTotalPages =
    laneFilter === "QUEUE" ? queueTotalPages : secondaryTotalPages;
  const safePage = Math.min(page, activeTotalPages - 1);
  const pagedQueue =
    counterTotalElements > visibleQueue.length
      ? visibleQueue
      : visibleQueue.slice(
          safePage * INTAKE_PAGE_SIZE,
          (safePage + 1) * INTAKE_PAGE_SIZE,
        );
  const pagedSecondaryAppointments = visibleSecondaryAppointments.slice(
    safePage * INTAKE_PAGE_SIZE,
    (safePage + 1) * INTAKE_PAGE_SIZE,
  );

  const notCheckedInCount = pendingCheckIn.length;
  const appointmentCount = appointments.filter((item) =>
    DAILY_RECEPTION_STATUSES.has(
      effectiveReceptionStatus(item.status, item.startTime, item.examFeePaid),
    ),
  ).length;

  function claimOf(targetId: string): ReceptionCounterClaim | undefined {
    return activeClaims.find((c) => c.appointmentId === targetId);
  }

  async function loadCashPaymentModal(
    clinical: CashClinicalVisit,
    counterEntryId?: string | null,
  ) {
    const preview: ClinicalVisitOrderPaymentItems =
      await getClinicalVisitOrderPaymentItems(clinical.visitId);
    const total = preview.items.reduce((sum, item) => sum + item.lineTotal, 0);
    setCashPayment({
      visitId: clinical.visitId,
      counterEntryId: counterEntryId ?? null,
      patientName: clinical.patientName,
      blockedReason: preview.blockedReason,
      resumableAttempt: preview.resumableAttempt,
      resumableItemIds: preview.resumableItemIds,
      invoice: {
        id: clinical.visitId,
        invoiceNumber: "Lượt khám " + formatVisitDisplayId(clinical.visitId),
        appointmentId: null,
        visitId: clinical.visitId,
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
  }

  async function dispatchWalkInTicket(ticket: CounterTicketItem) {
    void callCounterTicket(ticket.entryId)
      .catch(() => {})
      .finally(() => void reload());
    setClaimNotice(
      `Đang gọi số ${ticket.queueNumber}${ticket.displayName ? ` (${ticket.displayName})` : ""}.`,
    );
    try {
      const target = await getCounterTicketDispatchTarget(ticket.entryId);
      if (target.action === "OPEN_CASH_PAYMENT" && target.visitId) {
        const clinical = cashClinicalVisits.find(
          (c) => c.visitId === target.visitId,
        ) ?? {
          visitId: target.visitId,
          patientProfileId: target.patientProfileId ?? "",
          patientName: target.patientName ?? ticket.displayName ?? "Bệnh nhân",
          queuedAt: ticket.arrivedAt,
          queuedAtMs: Date.parse(ticket.arrivedAt) || 0,
          unpaidOrderCount: 0,
          amountDue: 0,
          serviceSummary: "",
        };
        await loadCashPaymentModal(clinical, ticket.entryId);
        return;
      }
      if (
        target.action === "OPEN_APPOINTMENT" &&
        target.patientProfileId &&
        target.appointmentId
      ) {
        setCheckIn({
          patientId: target.patientProfileId,
          appointmentId: target.appointmentId,
          patientCode: target.patientCode,
          counterEntryId: ticket.entryId,
        });
        return;
      }
      setCheckIn({
        counterEntryId: ticket.entryId,
        initialSearch: target.searchHint,
        notice: target.notice ?? undefined,
      });
    } catch (cause) {
      setClaimNotice(messageFromError(cause));
      setCheckIn({
        counterEntryId: ticket.entryId,
        initialSearch: (ticket.phone ?? ticket.displayName ?? "").trim(),
      });
    }
  }

  async function callNextFromQueue() {
    if (unifiedQueue.length === 0) return;
    setClaimNotice("");
    setClaiming(true);
    try {
      const granted = await claimNextReceptionAppointment(
        unifiedQueue.map((item) => item.targetId),
      );
      if (!granted) {
        setClaimNotice("Các hồ sơ đang chờ hiện đã có quầy khác tiếp nhận.");
        void reload();
        return;
      }
      const picked = unifiedQueue.find(
        (item) => item.targetId === granted.appointmentId,
      );
      if (picked?.kind === "WALK_IN") {
        await dispatchWalkInTicket(picked.ticket);
      } else if (picked?.kind === "UNPAID_APPOINTMENT") {
        if (picked.ticket) {
          void callCounterTicket(picked.ticket.entryId).catch(() => {});
        }
        setCheckIn({
          patientId: picked.appointment.patientProfileId,
          appointmentId: picked.appointment.id,
          patientCode: picked.appointment.patientCode,
          counterEntryId: picked.ticket?.entryId,
        });
      } else if (picked?.kind === "CASH_CLINICAL_ORDER") {
        if (picked.ticket) {
          void callCounterTicket(picked.ticket.entryId).catch(() => {});
        }
        try {
          await loadCashPaymentModal(picked.clinical, picked.ticket?.entryId);
        } catch (cause) {
          void releaseReceptionAppointmentClaim(picked.targetId).catch(
            () => {},
          );
          setClaimNotice(messageFromError(cause));
        }
      }
      void reload();
    } catch (cause) {
      setClaimNotice(messageFromError(cause));
    } finally {
      setClaiming(false);
    }
  }

  async function openAppointmentCheckIn(appointment: ReceptionAppointment) {
    setClaimNotice("");
    setClaiming(true);
    try {
      const result = await claimReceptionAppointment(appointment.id);
      if (!result.claimed) {
        setClaimNotice(
          result.conflictMessage ?? "Hồ sơ đang được xử lý tại một quầy khác.",
        );
        void reload();
        return;
      }
      setCheckIn({
        patientId: appointment.patientProfileId,
        appointmentId: appointment.id,
        patientCode: appointment.patientCode,
      });
      void reload();
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409) {
        setClaimNotice(
          cause.message || "Hồ sơ đang được xử lý tại một quầy khác.",
        );
        void reload();
      } else {
        setClaimNotice(messageFromError(cause));
      }
    } finally {
      setClaiming(false);
    }
  }

  async function openClinicalCashPayment(
    clinical: CashClinicalVisit,
    counterEntryId?: string | null,
  ) {
    setClaimNotice("");
    setClaiming(true);
    try {
      const result = await claimReceptionAppointment(clinical.visitId);
      if (!result.claimed) {
        setClaimNotice(
          result.conflictMessage ?? "Hồ sơ đang được xử lý tại một quầy khác.",
        );
        void reload();
        return;
      }
      if (counterEntryId) {
        void callCounterTicket(counterEntryId).catch(() => {});
      }
      try {
        await loadCashPaymentModal(clinical, counterEntryId);
      } catch (cause) {
        void releaseReceptionAppointmentClaim(clinical.visitId).catch(() => {});
        setClaimNotice(messageFromError(cause));
      }
      void reload();
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409) {
        setClaimNotice(
          cause.message || "Hồ sơ đang được xử lý tại một quầy khác.",
        );
        void reload();
      } else {
        setClaimNotice(messageFromError(cause));
      }
    } finally {
      setClaiming(false);
    }
  }

  function closeCheckIn() {
    const closingAppointmentId = checkIn?.appointmentId;
    setCheckIn(null);
    if (closingAppointmentId) {
      void releaseReceptionAppointmentClaim(closingAppointmentId)
        .catch(() => {})
        .finally(() => void reload());
    }
  }

  function closeCashPayment() {
    const closingVisitId = cashPayment?.visitId;
    setCashPayment(null);
    if (closingVisitId) {
      void releaseReceptionAppointmentClaim(closingVisitId)
        .catch(() => {})
        .finally(() => void reload());
    }
  }

  if (checkIn) {
    return (
      <CheckInDialog
        inline
        {...checkIn}
        onClose={closeCheckIn}
        onUpdated={() => {
          void Promise.all([
            checkIn.appointmentId
              ? releaseReceptionAppointmentClaim(checkIn.appointmentId).catch(
                  () => {},
                )
              : Promise.resolve(),
            checkIn.counterEntryId
              ? completeCounterTicket(checkIn.counterEntryId, {
                  reason: "CARE_STARTED",
                }).catch(() => {})
              : Promise.resolve(),
          ]).finally(() => void reload());
        }}
      />
    );
  }

  return (
    <>
      <PageHeader
        title="Tiếp nhận bệnh nhân"
        actions={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <RefreshButton onClick={() => void reload()} />
            <Button variant="outline" onClick={() => setQrOpen(true)}>
              QR Check-in / Walk-in
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setManualWalkInName("");
                setManualWalkInPhone("");
                setManualWalkInServiceType("BOOKING");
                setManualWalkInOpen(true);
              }}
            >
              Cấp số Walk-in
            </Button>
            <Button onClick={() => setCheckIn({})}>
              <UserRoundPlus />
              Tiếp nhận bệnh nhân
            </Button>
            <RouteLink href="/reception/patients" size="default">
              Tra cứu hoặc tạo hồ sơ
            </RouteLink>
          </div>
        }
      />
      <ReceptionCounterBar
        assignedCounterLabel={assignedCounterLabel}
        unpaidCount={queuedAppointmentsCount}
        cashClinicalCount={queuedCashClinicalCount}
        walkInCount={walkInTickets.length}
        checkedInCount={checkedInItems.length}
        laneFilter={laneFilter}
        onLaneFilterChange={(lane) => {
          setLaneFilter(lane);
          setPage(0);
        }}
        onCallNext={() => void callNextFromQueue()}
        busy={claiming}
      />
      {claimNotice && (
        <p role="alert" className="mb-3 text-sm text-warning">
          {claimNotice}
        </p>
      )}
      <div className="mb-4 grid grid-cols-2 gap-3 rounded-lg border bg-card p-4 md:grid-cols-3">
        <div>
          <p className="text-xs text-muted-foreground">Lịch hẹn hôm nay</p>
          <p className="mt-2 text-2xl font-semibold">{appointmentCount}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Chưa check-in</p>
          <p className="mt-2 text-2xl font-semibold">{notCheckedInCount}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Ngày phòng khám</p>
          <p className="mt-2 font-medium">{dateText(today)}</p>
        </div>
      </div>
      <div className="mb-4 w-full sm:w-72">
        <TextField
          label="Tìm theo tên hoặc mã hồ sơ"
          value={search}
          maxLength={SEARCH_MAX_LENGTH}
          onChange={(value) => {
            setSearch(value);
            setPage(0);
          }}
        />
      </div>
      {error && (
        <p role="alert" className="mb-3 text-sm text-destructive">
          {error}
        </p>
      )}

      {laneFilter === "QUEUE" ? (
        <>
          <TableFrame>
            <Table aria-label="Luồng chờ quầy">
              <TableHeader>
                <TableRow>
                  <TableHead>STT quầy</TableHead>
                  <TableHead>Phân loại</TableHead>
                  <TableHead>Thời gian</TableHead>
                  <TableHead>Bệnh nhân</TableHead>
                  <TableHead>Chi tiết</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead>Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pagedQueue.map(({ entry, queueNumber }) => {
                  const held = claimOf(entry.targetId);
                  const heldByOther =
                    held &&
                    currentAccountId &&
                    held.claimedByAccountId !== currentAccountId;

                  if (entry.kind === "WALK_IN") {
                    const { ticket } = entry;
                    return (
                      <TableRow key={`walkin-${ticket.entryId}`}>
                        <TableCell className="font-semibold tabular-nums text-foreground">
                          {ticket.queueNumber}
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary">Khách vãng lai</Badge>
                        </TableCell>
                        <TableCell>{timeText(ticket.arrivedAt)}</TableCell>
                        <TableCell>
                          <PatientName
                            name={ticket.displayName ?? "Khách vãng lai"}
                            code={`Số ${ticket.queueNumber}`}
                          />
                        </TableCell>
                        <TableCell className="min-w-44 whitespace-normal">
                          <p className="text-sm font-medium text-foreground">
                            {ticket.serviceType === "APPOINTMENT_PAYMENT"
                              ? "Thanh toán lịch hẹn"
                              : ticket.serviceType === "CLINICAL_ORDER_PAYMENT"
                                ? "Thanh toán chỉ định"
                                : ticket.serviceType === "BOOKING"
                                  ? "Đặt lịch khám"
                                  : "Chưa chọn loại dịch vụ"}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {ticket.phone
                              ? `SĐT: ${ticket.phone}`
                              : "Chưa tạo hồ sơ bệnh nhân"}
                          </p>
                        </TableCell>
                        <TableCell>
                          {renderQueueStatusBadge(ticket.status)}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              size="sm"
                              disabled={claiming}
                              onClick={() => void dispatchWalkInTicket(ticket)}
                            >
                              Tiếp nhận
                            </Button>
                            {ticket.status === "ABSENT" ? (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={claiming}
                                onClick={() => {
                                  void recallCounterTicket(ticket.entryId)
                                    .catch(() => {})
                                    .finally(() => void reload());
                                }}
                              >
                                Gọi lại
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={claiming}
                                onClick={() => {
                                  void markCounterTicketAbsent(ticket.entryId)
                                    .catch(() => {})
                                    .finally(() => void reload());
                                }}
                              >
                                Vắng mặt
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={claiming}
                              onClick={() => {
                                void completeCounterTicket(ticket.entryId, {
                                  reason: "CANCELLED",
                                })
                                  .catch(() => {})
                                  .finally(() => void reload());
                              }}
                            >
                              Hủy số
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  }

                  if (entry.kind === "CASH_CLINICAL_ORDER") {
                    const { clinical, ticket } = entry;
                    return (
                      <TableRow key={`clinical-${clinical.visitId}`}>
                        <TableCell className="font-semibold tabular-nums text-foreground">
                          {queueNumber ?? "—"}
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary">Chỉ định tiền mặt</Badge>
                        </TableCell>
                        <TableCell>{timeText(clinical.queuedAt)}</TableCell>
                        <TableCell>
                          <PatientName
                            name={clinical.patientName}
                            code={formatVisitDisplayId(clinical.visitId)}
                          />
                        </TableCell>
                        <TableCell className="min-w-44 whitespace-normal">
                          <p className="font-medium">
                            {clinical.unpaidOrderCount} chỉ định ·{" "}
                            {money(clinical.amountDue)}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {clinical.serviceSummary}
                          </p>
                        </TableCell>
                        <TableCell>
                          {renderQueueStatusBadge(ticket?.status)}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-2">
                            {heldByOther ? (
                              <Badge variant="secondary">
                                Đang xử lý tại {held.holderLabel}
                              </Badge>
                            ) : (
                              <Button
                                size="sm"
                                disabled={claiming}
                                onClick={() =>
                                  void openClinicalCashPayment(
                                    clinical,
                                    ticket?.entryId,
                                  )
                                }
                              >
                                Thu tiền mặt
                              </Button>
                            )}
                            {ticket &&
                              (ticket.status === "ABSENT" ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={claiming}
                                  onClick={() => {
                                    void recallCounterTicket(ticket.entryId)
                                      .catch(() => {})
                                      .finally(() => void reload());
                                  }}
                                >
                                  Gọi lại
                                </Button>
                              ) : (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={claiming}
                                  onClick={() => {
                                    void markCounterTicketAbsent(ticket.entryId)
                                      .catch(() => {})
                                      .finally(() => void reload());
                                  }}
                                >
                                  Vắng mặt
                                </Button>
                              ))}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  }

                  const { appointment, ticket } = entry;
                  const arrivalRecord = arrivals.find(
                    (arrival) => arrival.appointmentId === appointment.id,
                  );
                  return (
                    <TableRow key={`appt-${appointment.id}`}>
                      <TableCell className="font-semibold tabular-nums text-foreground">
                        {queueNumber ?? "—"}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">Đặt lịch khám</Badge>
                      </TableCell>
                      <TableCell>{timeText(appointment.startTime)}</TableCell>
                      <TableCell>
                        <PatientName
                          name={
                            appointment.patientName ?? "Chưa có tên bệnh nhân"
                          }
                          code={appointment.patientCode ?? ""}
                        />
                      </TableCell>
                      <TableCell className="min-w-44 whitespace-normal">
                        <p>
                          {appointment.doctorDisplayName ?? "Chưa phân bác sĩ"}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {arrivalRecord?.source === "PATIENT_QR"
                            ? "Đã quét QR"
                            : arrivalRecord
                              ? "Đã xác nhận tại quầy"
                              : "Chưa quét QR"}
                        </p>
                      </TableCell>
                      <TableCell>
                        {renderQueueStatusBadge(ticket?.status)}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            variant="outline"
                            onClick={() => setDetail(appointment)}
                          >
                            Xem chi tiết
                          </Button>
                          {heldByOther ? (
                            <Badge variant="secondary">
                              Đang xử lý tại {held.holderLabel}
                            </Badge>
                          ) : (
                            <Button
                              disabled={claiming}
                              onClick={() =>
                                void openAppointmentCheckIn(appointment)
                              }
                            >
                              Hỗ trợ tiếp nhận
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {visibleQueue.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="h-24 text-center whitespace-normal text-muted-foreground"
                    >
                      Không có lượt chờ nào tại quầy.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableFrame>
          <TablePagination
            page={safePage}
            totalPages={queueTotalPages}
            totalItems={queueTotalItems}
            onPageChange={setPage}
          />
        </>
      ) : (
        <>
          <TableFrame>
            <Table
              aria-label={
                laneFilter === "CHECKED_IN"
                  ? "Danh sách đã tiếp nhận"
                  : "Danh sách chờ quét QR"
              }
            >
              <TableHeader>
                <TableRow>
                  <TableHead>STT</TableHead>
                  <TableHead>Giờ hẹn</TableHead>
                  <TableHead>Bệnh nhân</TableHead>
                  <TableHead>Bác sĩ</TableHead>
                  <TableHead>Phí khám</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead>Check-in</TableHead>
                  <TableHead>Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pagedSecondaryAppointments.map((appointment) => {
                  const held = claimOf(appointment.id);
                  const heldByOther =
                    held &&
                    currentAccountId &&
                    held.claimedByAccountId !== currentAccountId;
                  return (
                    <TableRow key={appointment.id}>
                      <TableCell className="font-semibold tabular-nums text-foreground">
                        {appointment.receptionQueueNumber != null
                          ? `#${appointment.receptionQueueNumber}`
                          : "—"}
                      </TableCell>
                      <TableCell>{timeText(appointment.startTime)}</TableCell>
                      <TableCell>
                        <PatientName
                          name={
                            appointment.patientName ?? "Chưa có tên bệnh nhân"
                          }
                          code={appointment.patientCode ?? ""}
                        />
                      </TableCell>
                      <TableCell>
                        {appointment.doctorDisplayName ?? "Chưa phân bác sĩ"}
                      </TableCell>
                      <TableCell>
                        {appointment.examFeeStatus === "REFUNDED"
                          ? "Đã hoàn tiền"
                          : appointment.examFeeStatus === "REFUND_PENDING"
                            ? "Chờ hoàn tiền"
                            : appointment.examFeePaid === true
                              ? "Đã thanh toán"
                              : appointment.examFeePaid === false
                                ? "Chưa thanh toán"
                                : "Chưa rõ"}
                      </TableCell>
                      <TableCell>
                        <Status
                          value={receptionStatusValue(
                            effectiveReceptionStatus(
                              appointment.status,
                              appointment.startTime,
                              appointment.examFeePaid,
                            ),
                          )}
                        />
                      </TableCell>
                      <TableCell>
                        {appointment.visitId
                          ? "Đã check-in"
                          : arrivals.find(
                                (arrival) =>
                                  arrival.appointmentId === appointment.id,
                              )?.source === "PATIENT_QR"
                            ? "Đã quét QR"
                            : arrivals.some(
                                  (arrival) =>
                                    arrival.appointmentId === appointment.id,
                                )
                              ? "Đã xác nhận tại quầy"
                              : "Chờ quét QR"}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            variant="outline"
                            onClick={() => setDetail(appointment)}
                          >
                            Xem chi tiết
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {visibleSecondaryAppointments.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={8}
                      className="h-24 text-center whitespace-normal text-muted-foreground"
                    >
                      {laneFilter === "CHECKED_IN"
                        ? "Chưa có bệnh nhân nào được tiếp nhận hôm nay."
                        : "Không có lịch hẹn đã thanh toán nào đang chờ quét QR."}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableFrame>
          <TablePagination
            page={safePage}
            totalPages={secondaryTotalPages}
            totalItems={visibleSecondaryAppointments.length}
            onPageChange={setPage}
          />
        </>
      )}

      {detail && (
        <IntakeAppointmentDetail
          appointment={detail}
          onClose={() => setDetail(null)}
          onCheckIn={(appointment) => {
            setDetail(null);
            void openAppointmentCheckIn(appointment);
          }}
        />
      )}
      {qrOpen && <ReceptionArrivalQr onClose={() => setQrOpen(false)} />}
      {manualWalkInOpen && (
        <FormModal
          title="Cấp số Walk-in"
          description="Dùng cho khách vãng lai không có điện thoại quét QR. Hệ thống sẽ cấp số thứ tự tiếp theo trong ngày."
          onClose={() => setManualWalkInOpen(false)}
        >
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (!manualWalkInName.trim()) {
                setError("Vui lòng nhập họ và tên.");
                return;
              }
              if (!manualWalkInPhone.trim()) {
                setError("Vui lòng nhập số điện thoại.");
                return;
              }
              setIssuingWalkIn(true);
              void issueWalkInCounterTicketManual({
                displayName: manualWalkInName,
                phone: manualWalkInPhone,
                serviceType: manualWalkInServiceType,
              })
                .then((created) => {
                  setClaimNotice(
                    `Đã cấp số thứ tự ${created.queueNumber}${created.displayName ? ` cho ${created.displayName}` : ""}.`,
                  );
                  setManualWalkInOpen(false);
                  void reload();
                })
                .catch((cause) => setError(messageFromError(cause)))
                .finally(() => setIssuingWalkIn(false));
            }}
          >
            <TextField
              label="Họ và tên *"
              value={manualWalkInName}
              maxLength={120}
              onChange={setManualWalkInName}
            />
            <TextField
              label="Số điện thoại *"
              value={manualWalkInPhone}
              maxLength={20}
              onChange={setManualWalkInPhone}
            />
            <div className="space-y-1.5">
              <label
                htmlFor="manual-walk-in-service-type"
                className="text-sm font-medium text-foreground"
              >
                Loại dịch vụ
              </label>
              <select
                id="manual-walk-in-service-type"
                value={manualWalkInServiceType}
                onChange={(e) =>
                  setManualWalkInServiceType(
                    e.target.value as
                      | "BOOKING"
                      | "APPOINTMENT_PAYMENT"
                      | "CLINICAL_ORDER_PAYMENT",
                  )
                }
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                <option value="BOOKING">Đặt lịch khám</option>
                <option value="APPOINTMENT_PAYMENT">Thanh toán lịch hẹn</option>
                <option value="CLINICAL_ORDER_PAYMENT">
                  Thanh toán chỉ định
                </option>
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setManualWalkInOpen(false)}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={issuingWalkIn}>
                {issuingWalkIn ? "Đang cấp số…" : "Cấp số"}
              </Button>
            </div>
          </form>
        </FormModal>
      )}
      {cashPayment && (
        <CounterPaymentForm
          invoice={cashPayment.invoice}
          clinicalVisitId={cashPayment.visitId}
          title={`Thu tiền mặt chỉ định · ${cashPayment.patientName}`}
          description="Thu tiền mặt các chỉ định cận lâm sàng bác sĩ đã chuyển ra quầy. Sau khi xác nhận, hệ thống tự động đẩy vào hàng chờ phòng cận lâm sàng."
          blockedReason={cashPayment.blockedReason}
          initialQrAttempt={cashPayment.resumableAttempt}
          initialSelectedItemIds={cashPayment.resumableItemIds}
          allowedMethods={["CASH"]}
          onClose={closeCashPayment}
          onPaid={async (paymentId) => {
            const paidVisitId = cashPayment.visitId;
            const entryId = cashPayment.counterEntryId;
            setCashPayment(null);
            setReceiptPaymentId(paymentId);
            if (entryId) {
              await completeCounterTicket(entryId, {
                visitId: paidVisitId,
                reason: "CARE_STARTED",
              }).catch(() => {});
            }
            await releaseReceptionAppointmentClaim(paidVisitId).catch(() => {});
            await reload();
          }}
        />
      )}
      {receiptPaymentId && (
        <PaymentReceiptDialog
          paymentId={receiptPaymentId}
          onClose={() => setReceiptPaymentId(null)}
        />
      )}
    </>
  );
}
