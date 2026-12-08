"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { UserRoundPlus } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { RefreshButton } from "@/components/RefreshButton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api/apiError";
import { messageFromError } from "@/lib/messages/appMessages";
import {
  claimNextReceptionAppointment,
  claimReceptionAppointment,
  getReceptionCounterClaimsState,
  listClinicalOrderingRounds,
  listReceptionAppointments,
  listReceptionArrivals,
  releaseReceptionAppointmentClaim,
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
import { IntakeAppointmentDetail } from "./IntakeAppointmentDetail";
import { ReceptionArrivalQr } from "./ReceptionArrivalQr";
import {
  ReceptionCounterBar,
  type IntakeLaneFilter,
} from "./ReceptionCounterBar";
import {
  dateText,
  PatientName,
  RouteLink,
  Status,
  TextField,
  timeText,
  SEARCH_MAX_LENGTH,
} from "./ReceptionUi";

const CHECKED_IN_STATUSES = new Set(["CHECKED_IN", "IN_PROGRESS", "COMPLETED"]);

type CheckInTarget = { patientId?: string; appointmentId?: string; patientCode?: string | null };

/** Màn tiếp nhận hôm nay: lịch hẹn trong ngày, trạng thái đến và điểm mở hộp thoại tiếp nhận. */
export function IntakeScreen() {
  const params = useSearchParams();
  const [search, setSearch] = useState("");
  const [laneFilter, setLaneFilter] = useState<IntakeLaneFilter>("ALL");
  const [appointments, setAppointments] = useState<ReceptionAppointment[]>([]);
  const [arrivals, setArrivals] = useState<ReceptionArrival[]>([]);
  const [clinicalBillingCount, setClinicalBillingCount] = useState(0);
  const [currentAccountId, setCurrentAccountId] = useState<string>("");
  const [assignedCounterLabel, setAssignedCounterLabel] = useState<string | null>(null);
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
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date());
  const [error, setError] = useState("");
  const [qrOpen, setQrOpen] = useState(false);
  const [detail, setDetail] = useState<ReceptionAppointment | null>(null);
  const reload = useCallback(async () => {
    const [appointmentsResult, arrivalsResult, clinicalResult, counterStateResult] =
      await Promise.allSettled([
        listReceptionAppointments({ from: today, to: today }),
        listReceptionArrivals({ date: today }),
        listClinicalOrderingRounds(0),
        getReceptionCounterClaimsState(),
      ]);
    if (appointmentsResult.status === "fulfilled")
      setAppointments(appointmentsResult.value.items);
    if (arrivalsResult.status === "fulfilled")
      setArrivals(arrivalsResult.value.items);
    if (clinicalResult.status === "fulfilled") {
      const unpaidRounds = clinicalResult.value.items.filter((round) =>
        round.orders.some((order) => order.paymentStatus !== "PAID"),
      ).length;
      setClinicalBillingCount(unpaidRounds);
    }
    if (counterStateResult.status === "fulfilled") {
      const state = counterStateResult.value;
      setCurrentAccountId(state.currentAccountId);
      setAssignedCounterLabel(state.assignedCounterLabel);
      setActiveClaims(state.claims);
    }
    const failed = [appointmentsResult, arrivalsResult].find(
      (result): result is PromiseRejectedResult => result.status === "rejected",
    );
    setError(failed ? messageFromError(failed.reason) : "");
  }, [today]);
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
    if (aArrived !== undefined && bArrived !== undefined && aArrived !== bArrived) {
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
  const paidLaneItems = pendingCheckIn.filter(
    (appointment) => appointment.examFeePaid === true,
  );
  const unpaidLaneItems = pendingCheckIn.filter(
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
  const visible = orderedAppointments.filter((item) => {
    const status = effectiveReceptionStatus(
      item.status,
      item.startTime,
      item.examFeePaid,
    );
    if (laneFilter === "CHECKED_IN") {
      if (!CHECKED_IN_STATUSES.has(status)) return false;
    } else if (laneFilter === "PAID") {
      if (status !== "CONFIRMED" || item.examFeePaid !== true) return false;
    } else if (laneFilter === "UNPAID") {
      if (status !== "CONFIRMED" || item.examFeePaid === true) return false;
    } else if (status !== "CONFIRMED" && status !== "NO_SHOW") {
      return false;
    }
    if (!search) return true;
    return [item.patientName, item.patientProfileId]
      .filter((value): value is string => Boolean(value))
      .some((value) =>
        value.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
      );
  });
  const notCheckedInCount = pendingCheckIn.length;
  const appointmentCount = appointments.filter((item) =>
    DAILY_RECEPTION_STATUSES.has(
      effectiveReceptionStatus(item.status, item.startTime, item.examFeePaid),
    ),
  ).length;

  function claimOf(appointmentId: string): ReceptionCounterClaim | undefined {
    return activeClaims.find((c) => c.appointmentId === appointmentId);
  }

  async function callNextIntake() {
    const orderedCandidates =
      laneFilter === "PAID"
        ? paidLaneItems
        : laneFilter === "UNPAID"
          ? unpaidLaneItems
          : [...paidLaneItems, ...unpaidLaneItems];
    if (orderedCandidates.length === 0) return;
    setClaimNotice("");
    setClaiming(true);
    try {
      const granted = await claimNextReceptionAppointment(
        orderedCandidates.map((item) => item.id),
      );
      if (!granted) {
        setClaimNotice("Các hồ sơ đang chờ hiện đã có quầy khác tiếp nhận.");
        void reload();
        return;
      }
      const picked = orderedCandidates.find(
        (item) => item.id === granted.appointmentId,
      );
      if (picked) {
        setCheckIn({
          patientId: picked.patientProfileId,
          appointmentId: picked.id,
          patientCode: picked.patientCode,
        });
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
          result.conflictMessage ??
            "Hồ sơ đang được xử lý tại một quầy khác.",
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
        const body = cause.body as { conflictMessage?: string } | null;
        setClaimNotice(
          body?.conflictMessage ?? "Hồ sơ đang được xử lý tại một quầy khác.",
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

  if (checkIn) {
    return (
      <CheckInDialog
        inline
        {...checkIn}
        onClose={closeCheckIn}
        onUpdated={() => {
          if (checkIn.appointmentId) {
            void releaseReceptionAppointmentClaim(checkIn.appointmentId).catch(
              () => {},
            );
          }
          void reload();
        }}
      />
    );
  }

  return (
    <>
      <PageHeader
        title="Tiếp nhận bệnh nhân"
        description="Theo dõi lịch hẹn và trạng thái QR check-in hôm nay; hỗ trợ tiếp nhận tại quầy khi cần."
        actions={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <RefreshButton onClick={() => void reload()} />
            <Button variant="outline" onClick={() => setQrOpen(true)}>
              Check-in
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
        paidCount={paidLaneItems.length}
        unpaidCount={unpaidLaneItems.length}
        checkedInCount={checkedInItems.length}
        clinicalBillingCount={clinicalBillingCount}
        laneFilter={laneFilter}
        onLaneFilterChange={setLaneFilter}
        onCallNextIntake={() => void callNextIntake()}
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
          onChange={setSearch}
        />
      </div>
      {error && (
        <p role="alert" className="mb-3 text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left">
              <th className="p-3">STT</th>
              <th className="p-3">Giờ hẹn</th>
              <th className="p-3">Bệnh nhân</th>
              <th className="p-3">Bác sĩ</th>
              <th className="p-3">Phí khám</th>
              <th className="p-3">Trạng thái</th>
              <th className="p-3">Check-in</th>
              <th className="p-3">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((appointment) => (
              <tr key={appointment.id} className="border-b last:border-0">
                <td className="p-3 font-semibold tabular-nums text-foreground">
                  {appointment.receptionQueueNumber != null
                    ? `#${appointment.receptionQueueNumber}`
                    : "—"}
                </td>
                <td className="p-3">{timeText(appointment.startTime)}</td>
                <td className="p-3">
                  <PatientName
                    name={appointment.patientName ?? "Chưa có tên bệnh nhân"}
                    code={appointment.patientCode ?? ""}
                  />
                </td>
                <td className="p-3">
                  {appointment.doctorDisplayName ?? "Chưa phân bác sĩ"}
                </td>
                <td className="p-3">
                  {appointment.examFeePaid === true
                    ? "Đã thanh toán"
                    : appointment.examFeePaid === false
                      ? "Chưa thanh toán"
                      : "Chưa rõ"}
                </td>
                <td className="p-3">
                  <Status
                    value={receptionStatusValue(
                      effectiveReceptionStatus(
                        appointment.status,
                        appointment.startTime,
                        appointment.examFeePaid,
                      ),
                    )}
                  />
                </td>
                <td className="p-3">
                  {appointment.visitId
                    ? "Đã check-in"
                    : arrivals.find(
                          (arrival) => arrival.appointmentId === appointment.id,
                        )?.source === "PATIENT_QR"
                      ? "Đã quét QR"
                      : arrivals.some(
                            (arrival) =>
                              arrival.appointmentId === appointment.id,
                          )
                        ? "Đã xác nhận tại quầy"
                        : "Chưa quét"}
                </td>
                <td className="p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="outline"
                      onClick={() => setDetail(appointment)}
                    >
                      Xem chi tiết
                    </Button>
                    {["CONFIRMED", "NO_SHOW"].includes(
                      effectiveReceptionStatus(
                        appointment.status,
                        appointment.startTime,
                        appointment.examFeePaid,
                      ),
                    ) && (() => {
                      const held = claimOf(appointment.id);
                      const heldByOther =
                        held &&
                        currentAccountId &&
                        held.claimedByAccountId !== currentAccountId;
                      if (heldByOther) {
                        return (
                          <Badge variant="secondary">
                            Đang xử lý tại {held.holderLabel}
                          </Badge>
                        );
                      }
                      return (
                        <Button
                          disabled={claiming}
                          onClick={() => void openAppointmentCheckIn(appointment)}
                        >
                          Hỗ trợ tiếp nhận
                        </Button>
                      );
                    })()}
                  </div>
                </td>
              </tr>
            ))}
            {visible.length === 0 && (
              <tr>
                <td
                  colSpan={8}
                  className="p-6 text-center text-muted-foreground"
                >
                  {laneFilter === "CHECKED_IN"
                    ? "Chưa có bệnh nhân nào được tiếp nhận hôm nay."
                    : "Không có lịch hẹn cần tiếp nhận."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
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
    </>
  );
}
