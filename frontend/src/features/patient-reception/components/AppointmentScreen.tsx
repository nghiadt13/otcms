"use client";

import { ArrowLeft } from "lucide-react";
import { useEffect, useState, type ComponentType } from "react";
import { useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/PageHeader";
import { RefreshButton } from "@/components/RefreshButton";
import { TablePagination } from "@/components/admin/TablePagination";
import { Button } from "@/components/ui/button";
import { isApiError } from "@/lib/api/apiError";
import { formatCurrencyVnd } from "@/lib/format/formatCurrencyVnd";
import {
  listReceptionAppointments,
  type ReceptionAppointment,
} from "../api/receptionLiveApi";
import { formatReceptionDisplayCode } from "../format/receptionDisplayCode";
import { effectiveReceptionStatus } from "../schema/intakeAppointmentStatus";
import {
  clinicLocal,
  DataTable,
  dateText,
  InfoRow,
  PatientName,
  RouteLink,
  SelectField,
  Status,
  TextField,
  timeText,
  SEARCH_MAX_LENGTH,
} from "./ReceptionUi";
import { ReceptionBookingDialog } from "./ReceptionBookingDialog";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAGE_SIZE = 10;
const REFRESH_MS = 10_000;
const STATUS_OPTIONS = [
  { value: "", label: "Tất cả" },
  { value: "CONFIRMED", label: "Đã đặt lịch" },
  { value: "CHECKED_IN", label: "Đã tiếp nhận" },
  { value: "IN_PROGRESS", label: "Đang khám" },
  { value: "COMPLETED", label: "Đã hoàn thành" },
  { value: "CANCELLED", label: "Đã hủy" },
  { value: "NO_SHOW", label: "Không đến" },
];

/** Maps backend appointment status to the badge keys defined in ReceptionUi. */
function badgeKey(status: string) {
  return (
    {
      CONFIRMED: "booked",
      CHECKED_IN: "checked-in",
      IN_PROGRESS: "examining",
      COMPLETED: "completed",
      CANCELLED: "cancelled",
      NO_SHOW: "no-show",
      // Giữ giờ chờ thanh toán: BE đã ẩn khỏi danh sách lễ tân; chỉ để lỡ trả ra thì không hiện chuỗi thô.
      AWAITING_PAYMENT: "pending",
      PAYMENT_EXPIRED: "cancelled",
    }[status] ?? status
  );
}

const effectiveStatus = (a: ReceptionAppointment) =>
  effectiveReceptionStatus(a.status, a.startTime, a.examFeePaid);

const canCheckIn = (a: ReceptionAppointment) =>
  ["CONFIRMED", "NO_SHOW"].includes(effectiveStatus(a));
const checkInHref = (a: ReceptionAppointment) =>
  `/reception?patientId=${a.patientProfileId}&appointmentId=${a.id}`;

function ExamFeeSummary({
  appointment: a,
  showAmount = true,
}: {
  appointment: ReceptionAppointment;
  showAmount?: boolean;
}) {
  if ((a.servicePrice == null || !showAmount) && a.examFeePaid == null) {
    return <span className="text-muted-foreground">Chưa rõ</span>;
  }
  const amount =
    showAmount && a.servicePrice != null
      ? `${formatCurrencyVnd(a.servicePrice)} · `
      : "";
  if (a.examFeeStatus === "REFUNDED") {
    return (
      <span className="font-medium text-info tabular-nums">
        {amount}Đã hoàn tiền
      </span>
    );
  }
  if (a.examFeeStatus === "REFUND_PENDING") {
    return (
      <span className="font-medium text-warning tabular-nums">
        {amount}Chờ hoàn tiền
      </span>
    );
  }
  if (a.examFeePaid === true) {
    return (
      <span className="font-medium text-success tabular-nums">
        {amount}Đã thanh toán
      </span>
    );
  }
  if (a.examFeePaid === false) {
    return (
      <span className="font-medium text-warning tabular-nums">
        {amount}Chưa thanh toán
      </span>
    );
  }
  return showAmount && a.servicePrice != null ? (
    <span className="tabular-nums">{formatCurrencyVnd(a.servicePrice)}</span>
  ) : (
    <span className="text-muted-foreground">Chưa rõ</span>
  );
}

function AppointmentDetails({
  appointment: a,
  onBack,
  Actions,
  onChanged,
}: {
  appointment: ReceptionAppointment;
  onBack: () => void;
  Actions?: ComponentType<{
    appointment: ReceptionAppointment;
    onChanged: () => void;
  }>;
  onChanged: () => void;
}) {
  const showActions =
    (effectiveStatus(a) === "CONFIRMED" ||
      (effectiveStatus(a) === "NO_SHOW" && a.examFeePaid === true) ||
      ["CHECKED_IN", "IN_PROGRESS"].includes(effectiveStatus(a))) &&
    Boolean(Actions);
  const showCheckIn = canCheckIn(a);

  return (
    <>
      <PageHeader
        title="Chi tiết lịch hẹn"
        description="Thông tin lịch hẹn lấy trực tiếp từ hệ thống."
        actions={
          <Button variant="outline" onClick={onBack}>
            <ArrowLeft aria-hidden />
            Quay lại danh sách
          </Button>
        }
      />
      <section
        aria-label="Chi tiết lịch hẹn"
        className="space-y-6 rounded-xl border bg-card p-5 sm:p-6"
      >
        <dl>
          <InfoRow label="Mã lịch hẹn">
            <span className="font-mono">
              {formatReceptionDisplayCode("AP", a.id)}
            </span>
          </InfoRow>
          <InfoRow label="Bệnh nhân">{a.patientName ?? "Chưa có tên"}</InfoRow>
          <InfoRow label="Ngày / giờ">{timeText(a.startTime)}</InfoRow>
          <InfoRow label="Dịch vụ">
            {a.serviceName ?? "Chưa có thông tin"}
          </InfoRow>
          <InfoRow label="Bác sĩ">
            {a.doctorDisplayName ?? "Chưa phân bác sĩ"}
          </InfoRow>
          <InfoRow label="Phí khám">
            <ExamFeeSummary appointment={a} />
          </InfoRow>
          {a.purpose && <InfoRow label="Lý do khám">{a.purpose}</InfoRow>}
          <InfoRow label="Trạng thái">
            <Status value={badgeKey(effectiveStatus(a))} />
          </InfoRow>
        </dl>
        {showActions || showCheckIn ? (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-4">
            {showActions && Actions ? (
              <Actions appointment={a} onChanged={onChanged} />
            ) : null}
            {showCheckIn ? (
              <RouteLink href={checkInHref(a)} size="default">
                Tiếp nhận
              </RouteLink>
            ) : null}
          </div>
        ) : null}
      </section>
    </>
  );
}

export function AppointmentScreen({
  Actions,
}: {
  Actions?: ComponentType<{
    appointment: ReceptionAppointment;
    onChanged: () => void;
  }>;
} = {}) {
  const params = useSearchParams();
  const rawPatient = params.get("patientId") ?? "";
  // Only a real profile id can filter; legacy mock ids would be rejected by the API.
  const patientProfileId = UUID.test(rawPatient) ? rawPatient : undefined;
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date());
  const [date, setDate] = useState(patientProfileId ? "" : today);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<ReceptionAppointment[]>([]);
  const [totalElements, setTotalElements] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState<ReceptionAppointment | null>(null);
  const [booking, setBooking] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const load = () =>
      listReceptionAppointments(
        {
          from: date || undefined,
          to: date || undefined,
          status: status && status !== "CANCELLED" ? status : undefined,
          patientProfileId,
          keyword: search.trim() || undefined,
          page,
          size: PAGE_SIZE,
        },
        controller.signal,
      )
        .then((result) => {
          setItems(result.items);
          setTotalElements(result.totalElements ?? result.items.length);
          setTotalPages(result.totalPages ?? 1);
          setError("");
          setLoaded(true);
        })
        .catch((cause) => {
          if (controller.signal.aborted) return;
          setError(
            isApiError(cause) ? cause.message : "Không thể tải lịch hẹn.",
          );
          setLoaded(true);
        });
    void load();
    const timer = window.setInterval(() => void load(), REFRESH_MS);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [date, status, patientProfileId, search, page, reloadKey]);

  const keyword = search.trim().toLocaleLowerCase();
  const rows = items
    .filter((a) => !status || effectiveStatus(a) === status)
    .filter(
      (a) =>
        !keyword ||
        (a.patientName ?? "").toLocaleLowerCase().includes(keyword) ||
        a.id.toLowerCase().startsWith(keyword) ||
        formatReceptionDisplayCode("AP", a.id)
          .toLocaleLowerCase()
          .includes(keyword),
    )
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  if (detail) {
    return (
      <AppointmentDetails
        appointment={detail}
        onBack={() => setDetail(null)}
        Actions={Actions}
        onChanged={() => {
          setDetail(null);
          setReloadKey((value) => value + 1);
        }}
      />
    );
  }

  return (
    <>
      <PageHeader
        title="Lịch hẹn"
        description="Xem lịch hẹn của phòng khám theo ngày và trạng thái; tiếp nhận bệnh nhân đã đến."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <RefreshButton onClick={() => setReloadKey((k) => k + 1)} />
            <Button onClick={() => setBooking(true)}>Đặt lịch hộ</Button>
          </div>
        }
      />
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <TextField
          label="Ngày hẹn (để trống để xem tất cả)"
          type="date"
          value={date}
          onChange={(value) => {
            setDate(value);
            setPage(0);
          }}
        />
        <TextField
          label="Tên bệnh nhân / mã lịch"
          value={search}
          maxLength={SEARCH_MAX_LENGTH}
          onChange={(value) => {
            setSearch(value);
            setPage(0);
          }}
        />
        <SelectField
          label="Trạng thái"
          value={status}
          onChange={(value) => {
            setStatus(value);
            setPage(0);
          }}
          options={STATUS_OPTIONS}
        />
      </div>
      {patientProfileId && (
        <p className="mb-4 text-muted-foreground">
          Đang xem lịch của một bệnh nhân.{" "}
          <RouteLink href="/reception/appointments">
            Xem tất cả bệnh nhân
          </RouteLink>
        </p>
      )}
      {error && (
        <p role="alert" className="mb-3 text-sm text-destructive">
          {error}
        </p>
      )}
      <DataTable
        key={`${date}-${search}-${status}`}
        label="Lịch hẹn"
        headers={[
          "Mã lịch",
          "Giờ hẹn",
          "Bệnh nhân",
          "Bác sĩ",
          "Phí khám",
          "Trạng thái",
          "Thao tác",
        ]}
        empty={
          loaded
            ? "Không có lịch hẹn phù hợp. Hãy đổi ngày hoặc bộ lọc."
            : "Đang tải lịch hẹn..."
        }
        rows={rows.map((a) => ({
          id: a.id,
          cells: [
            <span key="code" className="font-mono whitespace-nowrap">
              {formatReceptionDisplayCode("AP", a.id)}
            </span>,
            <div key="time">
              <p className="font-medium">
                {clinicLocal(a.startTime).slice(11, 16)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {dateText(a.startTime)}
              </p>
            </div>,
            <PatientName
              key="patient"
              name={a.patientName ?? "Chưa có tên"}
              code={
                a.patientCode
                  ? formatReceptionDisplayCode("BN", a.patientCode)
                  : ""
              }
            />,
            a.doctorDisplayName ?? "Chưa phân bác sĩ",
            <ExamFeeSummary key="fee" appointment={a} showAmount={false} />,
            <Status key="status" value={badgeKey(effectiveStatus(a))} />,
            <div key="actions" className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setDetail(a)}>
                Chi tiết
              </Button>
              {canCheckIn(a) &&
                clinicLocal(a.startTime).slice(0, 10) === today && (
                  <RouteLink href={checkInHref(a)}>Tiếp nhận</RouteLink>
                )}
            </div>,
          ],
        }))}
      />
      <TablePagination
        page={page}
        totalPages={Math.max(1, totalPages)}
        totalItems={totalElements}
        onPageChange={setPage}
      />
      {booking && (
        <ReceptionBookingDialog
          onBooked={() => {
            setBooking(false);
            setReloadKey((value) => value + 1);
          }}
          onClose={() => setBooking(false)}
        />
      )}
    </>
  );
}
