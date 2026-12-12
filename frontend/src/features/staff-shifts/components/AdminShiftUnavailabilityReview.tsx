"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarClock, CircleAlert, Inbox } from "lucide-react";
import { ConfirmActionDialog } from "@/components/admin/ConfirmActionDialog";
import { SearchField } from "@/components/admin/SearchField";
import { StatusBadge, type StatusTone } from "@/components/admin/StatusBadge";
import { TablePagination } from "@/components/admin/TablePagination";
import { PageHeader } from "@/components/PageHeader";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api/apiError";
import { apiRequest } from "@/lib/api/client";
import { messageFromError } from "@/lib/messages/appMessages";
import { notifySuccess } from "@/lib/messages/notify";
import { cn } from "@/lib/utils";

type RequestStatus = "PENDING" | "APPROVED" | "REJECTED" | "WITHDRAWN";

type RequestItem = {
  id: string;
  status: string;
  reason: string;
  staffProfileId: string;
  staffName: string;
  staffRole: string | null;
  startsAt: string;
  endsAt: string;
  createdAt: string;
  resolutionNote: string | null;
  version: number;
};

type Impact = {
  request: RequestItem;
  shifts: {
    id: string;
    startsAt: string;
    endsAt: string;
    roomName: string | null;
  }[];
  appointments: {
    appointmentId: string;
    status: string;
    startsAt: string;
    occupiedUntil: string;
    patientName?: string | null;
    serviceName?: string | null;
  }[];
  activeCareCount: number;
  canApprove: boolean;
};

type RequestPage = {
  items: RequestItem[];
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
};

type StatusCounts = {
  pending: number;
  approved: number;
  rejected: number;
  withdrawn: number;
};

const TABS: {
  value: RequestStatus;
  label: string;
  count: keyof StatusCounts;
}[] = [
  { value: "PENDING", label: "Chờ duyệt", count: "pending" },
  { value: "APPROVED", label: "Đã duyệt", count: "approved" },
  { value: "REJECTED", label: "Đã từ chối", count: "rejected" },
  { value: "WITHDRAWN", label: "Đã rút", count: "withdrawn" },
];

const ROLE_OPTIONS = [
  { value: "DOCTOR", label: "Bác sĩ" },
  { value: "RECEPTIONIST", label: "Lễ tân" },
  { value: "LAB_TECHNICIAN", label: "KTV xét nghiệm" },
  { value: "IMAGING_TECHNICIAN", label: "KTV chẩn đoán hình ảnh" },
];

const REQUEST_STATUS_LABEL: Record<
  string,
  { label: string; tone: StatusTone }
> = {
  PENDING: { label: "Chờ duyệt", tone: "warning" },
  APPROVED: { label: "Đã duyệt", tone: "success" },
  REJECTED: { label: "Đã từ chối", tone: "danger" },
  WITHDRAWN: { label: "Đã rút", tone: "neutral" },
};

const APPOINTMENT_STATUS_LABEL: Record<string, string> = {
  CONFIRMED: "Đã xác nhận",
  AWAITING_PAYMENT: "Chờ thanh toán",
  CHECKED_IN: "Đã tiếp nhận",
  IN_PROGRESS: "Đang khám",
};

const EMPTY_HINT: Record<RequestStatus, string> = {
  PENDING:
    "Không có yêu cầu nào đang chờ duyệt. Yêu cầu mới của nhân viên sẽ xuất hiện ở đây.",
  APPROVED: "Chưa có yêu cầu nào được duyệt.",
  REJECTED: "Chưa có yêu cầu nào bị từ chối.",
  WITHDRAWN: "Chưa có yêu cầu nào được nhân viên rút lại.",
};

const clinicFormat = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    ...options,
  });

const formatDateTime = (value: string) =>
  clinicFormat({ dateStyle: "medium", timeStyle: "short" }).format(
    new Date(value),
  );

const formatRange = (from: string, to: string) =>
  `${formatDateTime(from)} – ${formatDateTime(to)}`;

function roleLabel(role: string | null) {
  return ROLE_OPTIONS.find((item) => item.value === role)?.label ?? "Nhân viên";
}

function errorText(error: unknown) {
  return messageFromError(error);
}

function clinicDate(value: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(value));
  const part = (type: string) =>
    parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

type ReviewProps = {
  /** Trang Ca trực để chuyển khung; bỏ trống thì ẩn lối tắt (vai trò không có quyền xếp ca). */
  shiftsHref?: string;
  appointmentsHref?: string;
};

export function AdminShiftUnavailabilityReview({
  shiftsHref,
  appointmentsHref = "/admin/appointments",
}: ReviewProps) {
  const [status, setStatus] = useState<RequestStatus>("PENDING");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("");
  const [page, setPage] = useState(0);
  const [selectedId, setSelectedId] = useState("");
  const [revision, setRevision] = useState(0);
  const [counts, setCounts] = useState<StatusCounts | null>(null);
  const [loaded, setLoaded] = useState<{
    key: string;
    data: RequestPage | null;
    failed: boolean;
  }>({
    key: "",
    data: null,
    failed: false,
  });

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(search.trim());
      setPage(0);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const listKey = `${status}|${query}|${role}|${page}|${revision}`;
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({
      status,
      page: String(page),
      size: "20",
    });
    if (query) params.set("q", query);
    if (role) params.set("role", role);
    apiRequest<RequestPage>(
      `/api/v1/admin/shift-unavailability-requests?${params}`,
      {
        signal: controller.signal,
      },
    )
      .then((data) => {
        if (!controller.signal.aborted)
          setLoaded({ key: listKey, data, failed: false });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setLoaded({ key: listKey, data: null, failed: true });
      });
    return () => controller.abort();
  }, [listKey, page, query, role, status]);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<StatusCounts>(
      "/api/v1/admin/shift-unavailability-requests/counts",
      {
        signal: controller.signal,
      },
    )
      .then((data) => {
        if (!controller.signal.aborted) setCounts(data);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [revision]);

  const listLoading = loaded.key !== listKey;
  const items = !listLoading && loaded.data ? loaded.data.items : [];
  const activeId = items.some((item) => item.id === selectedId)
    ? selectedId
    : (items[0]?.id ?? "");
  const activeItem = items.find((item) => item.id === activeId) ?? null;

  function changeStatus(next: RequestStatus) {
    setStatus(next);
    setPage(0);
    setSelectedId("");
  }

  function afterDecision() {
    setSelectedId("");
    setPage(0);
    setRevision((value) => value + 1);
  }

  return (
    <main className="mx-auto w-full max-w-6xl">
      <PageHeader title="Yêu cầu báo nghỉ" />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Trạng thái yêu cầu"
          className="flex flex-wrap gap-1"
        >
          {TABS.map((tab) => {
            const selected = status === tab.value;
            const total = counts?.[tab.count];
            return (
              <Button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={selected}
                variant={selected ? "secondary" : "ghost"}
                size="sm"
                onClick={() => changeStatus(tab.value)}
              >
                {tab.label}
                {total !== undefined ? (
                  <span
                    className={cn(
                      "ml-1.5 rounded-4xl px-1.5 text-xs tabular-nums",
                      selected
                        ? "bg-background text-foreground"
                        : "bg-muted text-muted-foreground",
                      tab.value === "PENDING" &&
                        total > 0 &&
                        "bg-primary text-primary-foreground",
                    )}
                  >
                    {total}
                  </span>
                ) : null}
              </Button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <SearchField
            value={search}
            onChange={setSearch}
            placeholder="Tìm theo tên nhân viên"
            label="Tìm yêu cầu theo tên nhân viên"
          />
          <NativeSelect
            aria-label="Lọc theo vai trò"
            value={role}
            onChange={(event) => {
              setRole(event.target.value);
              setPage(0);
              setSelectedId("");
            }}
          >
            <NativeSelectOption value="">Mọi vai trò</NativeSelectOption>
            {ROLE_OPTIONS.map((option) => (
              <NativeSelectOption key={option.value} value={option.value}>
                {option.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <section aria-label="Danh sách yêu cầu" className="space-y-3">
          <div className="overflow-hidden rounded-lg border bg-card">
            {listLoading ? (
              <div
                className="space-y-px"
                role="status"
                aria-label="Đang tải yêu cầu"
              >
                {[0, 1, 2].map((row) => (
                  <div
                    key={row}
                    className="space-y-2 border-b p-4 last:border-b-0"
                  >
                    <Skeleton className="h-4 w-40" />
                    <Skeleton className="h-3 w-56" />
                    <Skeleton className="h-3 w-32" />
                  </div>
                ))}
              </div>
            ) : loaded.failed ? (
              <div
                role="alert"
                className="space-y-2 p-4 text-sm text-destructive"
              >
                <p>
                  Không tải được danh sách yêu cầu. Kiểm tra kết nối rồi thử
                  lại.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setRevision((value) => value + 1)}
                >
                  Thử lại
                </Button>
              </div>
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center gap-2 p-8 text-center text-sm text-muted-foreground">
                <Inbox aria-hidden className="size-8" />
                <p>
                  {query || role
                    ? "Không có yêu cầu nào khớp bộ lọc. Hãy bỏ bớt từ khóa hoặc vai trò."
                    : EMPTY_HINT[status]}
                </p>
              </div>
            ) : (
              <ul className="divide-y">
                {items.map((item) => {
                  const selected = item.id === activeId;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setSelectedId(item.id)}
                        className={cn(
                          "flex w-full flex-col gap-1 px-4 py-3 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none",
                          selected ? "bg-secondary" : "hover:bg-muted/60",
                        )}
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-semibold">
                            {item.staffName}
                          </span>
                          <span className="shrink-0 text-xs text-muted-foreground">
                            {roleLabel(item.staffRole)}
                          </span>
                        </span>
                        <span className="text-sm tabular-nums">
                          {formatRange(item.startsAt, item.endsAt)}
                        </span>
                        <span className="line-clamp-1 text-xs text-muted-foreground">
                          {item.reason}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          <TablePagination
            page={page}
            totalPages={loaded.data?.totalPages ?? 0}
            totalItems={listLoading ? 0 : (loaded.data?.totalItems ?? 0)}
            onPageChange={(next) => {
              setPage(next);
              setSelectedId("");
            }}
          />
        </section>

        <section aria-label="Chi tiết yêu cầu" className="min-w-0">
          {activeItem ? (
            <RequestDetail
              key={`${activeItem.id}:${revision}`}
              item={activeItem}
              shiftsHref={shiftsHref}
              appointmentsHref={appointmentsHref}
              onDecided={afterDecision}
            />
          ) : (
            <div className="flex min-h-48 flex-col items-center justify-center gap-2 rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              <CalendarClock aria-hidden className="size-8" />
              <p>
                {listLoading
                  ? "Đang tải…"
                  : "Chọn một yêu cầu ở danh sách để xem tác động và xử lý."}
              </p>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

function RequestDetail({
  item,
  shiftsHref,
  appointmentsHref,
  onDecided,
}: {
  item: RequestItem;
  shiftsHref?: string;
  appointmentsHref: string;
  onDecided: () => void;
}) {
  const [impact, setImpact] = useState<Impact | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [confirmApprove, setConfirmApprove] = useState(false);
  const [confirmCancelCheckedInId, setConfirmCancelCheckedInId] = useState<
    string | null
  >(null);
  const [refundSuccess, setRefundSuccess] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<Impact>(
      `/api/v1/admin/shift-unavailability-requests/${item.id}/impact`,
      {
        signal: controller.signal,
      },
    )
      .then((data) => {
        if (controller.signal.aborted) return;
        setImpact(data);
        setLoadFailed(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadFailed(true);
      });
    return () => controller.abort();
  }, [item.id, attempt]);

  const pending = item.status === "PENDING";
  const statusInfo = REQUEST_STATUS_LABEL[item.status] ?? {
    label: item.status,
    tone: "neutral" as StatusTone,
  };

  async function decide(decision: "APPROVE" | "REJECT") {
    if (!impact) return;
    setBusy(true);
    setError("");
    try {
      await apiRequest<RequestItem>(
        `/api/v1/admin/shift-unavailability-requests/${item.id}/decision?decision=${decision}`,
        {
          method: "POST",
          body: JSON.stringify({
            version: item.version,
            note: note.trim() || null,
          }),
        },
      );
      notifySuccess(
        decision === "APPROVE"
          ? `Đã duyệt yêu cầu của ${item.staffName}.`
          : `Đã từ chối yêu cầu của ${item.staffName}.`,
      );
      onDecided();
    } catch (cause) {
      setError(errorText(cause));
      if (cause instanceof ApiError && cause.status === 409)
        setAttempt((value) => value + 1);
      throw cause;
    } finally {
      setBusy(false);
    }
  }

  async function offerRefund(appointmentId: string) {
    setBusy(true);
    setError("");
    setRefundSuccess("");
    try {
      await apiRequest<void>(
        `/api/v1/admin/appointments/${appointmentId}/unavailability-refund-offer`,
        {
          method: "POST",
        },
      );
      setRefundSuccess("Đã gửi thông báo cho phép hoàn tiền đến bệnh nhân.");
      setAttempt((value) => value + 1);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  async function cancelCheckedInAndRefund(appointmentId: string) {
    setBusy(true);
    setError("");
    setRefundSuccess("");
    try {
      await apiRequest<void>(
        `/api/v1/admin/appointments/${appointmentId}/unavailability-checked-in-cancel`,
        {
          method: "POST",
          body: JSON.stringify({
            reason: "Bác sĩ báo bận và không có bác sĩ thay thế",
          }),
        },
      );
      setRefundSuccess(
        "Đã hủy lượt chờ của bệnh nhân và chuyển phí khám (nếu đã thu) sang chờ hoàn tiền.",
      );
      setAttempt((value) => value + 1);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  const blockedByCare = (impact?.activeCareCount ?? 0) > 0;
  const blockedByCheckedIn =
    impact?.appointments.some(
      (appointment) => appointment.status === "CHECKED_IN",
    ) ?? false;

  return (
    <article className="flex flex-col rounded-lg border bg-card">
      <header className="space-y-2 border-b p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-semibold">{item.staffName}</h2>
          <StatusBadge tone="info">{roleLabel(item.staffRole)}</StatusBadge>
          <StatusBadge tone={statusInfo.tone}>{statusInfo.label}</StatusBadge>
        </div>
        <p className="text-sm font-medium tabular-nums">
          {formatRange(item.startsAt, item.endsAt)}
        </p>
        <p className="text-sm text-muted-foreground">
          <span className="font-medium text-foreground">Lý do: </span>
          {item.reason}
        </p>
        <p className="text-xs text-muted-foreground">
          Gửi lúc {formatDateTime(item.createdAt)}
        </p>
        {item.resolutionNote ? (
          <p className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">Ghi chú xử lý: </span>
            {item.resolutionNote}
          </p>
        ) : null}
      </header>

      <div className="space-y-5 p-4">
        {!impact && !loadFailed ? (
          <div
            role="status"
            aria-label="Đang tải tác động"
            className="space-y-3"
          >
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : null}
        {loadFailed ? (
          <div role="alert" className="space-y-2 text-sm text-destructive">
            <p>Không tải được tác động của yêu cầu này.</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setAttempt((value) => value + 1)}
            >
              Thử lại
            </Button>
          </div>
        ) : null}

        {impact ? (
          <>
            <dl className="grid grid-cols-3 divide-x rounded-lg border text-center">
              {[
                ["Ca bị ảnh hưởng", impact.shifts.length],
                ["Lịch hẹn cần báo", impact.appointments.length],
                ["Lượt khám đang khám", impact.activeCareCount],
              ].map(([label, value]) => (
                <div key={label} className="px-2 py-3">
                  <dd className="text-xl font-semibold tabular-nums">
                    {value}
                  </dd>
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                </div>
              ))}
            </dl>

            {blockedByCare ? (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-md bg-destructive/10 p-3 text-sm text-destructive"
              >
                <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
                Còn lượt khám đang thực hiện trong khoảng này. Chờ hoàn tất rồi
                mới duyệt được.
              </p>
            ) : null}
            {blockedByCheckedIn ? (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-md bg-destructive/10 p-3 text-sm text-destructive"
              >
                <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
                Còn bệnh nhân đã tiếp nhận (check-in). Vui lòng chuyển bác sĩ
                phụ trách và sắp xếp lại khung trực trước khi duyệt.
              </p>
            ) : null}
            {!impact.canApprove &&
            !blockedByCare &&
            !blockedByCheckedIn &&
            pending ? (
              <p role="alert" className="text-sm text-destructive">
                Yêu cầu hiện không thể duyệt. Hãy tải lại trang để cập nhật tác
                động.
              </p>
            ) : null}

            <section className="space-y-2">
              <h3 className="text-sm font-semibold">
                Ca làm việc bị ảnh hưởng
              </h3>
              {impact.shifts.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Không có ca nào trong khoảng này.
                </p>
              ) : (
                <ul className="divide-y rounded-lg border">
                  {impact.shifts.map((shift) => (
                    <li
                      key={shift.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm"
                    >
                      <span className="tabular-nums">
                        {formatRange(shift.startsAt, shift.endsAt)}
                        {shift.roomName ? ` · ${shift.roomName}` : ""}
                      </span>
                      {shiftsHref ? (
                        <Link
                          className={buttonVariants({
                            variant: "outline",
                            size: "sm",
                          })}
                          href={`${shiftsHref}?${new URLSearchParams({
                            date: clinicDate(shift.startsAt),
                            staffId: item.staffProfileId,
                          })}`}
                        >
                          Chuyển khung trực
                        </Link>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {impact.appointments.length ? (
              <section className="space-y-2">
                <h3 className="text-sm font-semibold">Lịch hẹn bị ảnh hưởng</h3>
                {pending && impact.canApprove ? (
                  <p className="text-sm text-muted-foreground">
                    Khi duyệt, bệnh nhân sẽ được thông báo để tự đổi hoặc hủy
                    lịch. Lịch đã thanh toán mà không có bác sĩ thay thế thì
                    thông báo cho phép hoàn tiền.
                  </p>
                ) : null}
                {refundSuccess ? (
                  <p role="status" className="text-sm font-medium text-primary">
                    {refundSuccess}
                  </p>
                ) : null}
                <ul className="divide-y rounded-lg border">
                  {impact.appointments.map((appointment) => (
                    <li
                      key={appointment.appointmentId}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm"
                    >
                      <span className="space-y-0.5">
                        <span className="block tabular-nums">
                          {formatRange(
                            appointment.startsAt,
                            appointment.occupiedUntil,
                          )}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {APPOINTMENT_STATUS_LABEL[appointment.status] ??
                            appointment.status}
                          {appointment.status === "AWAITING_PAYMENT"
                            ? " · chưa hiện trong danh sách lịch hẹn"
                            : ""}
                        </span>
                        {appointment.patientName || appointment.serviceName ? (
                          <span className="block text-xs text-muted-foreground">
                            {[
                              appointment.patientName,
                              appointment.serviceName,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        ) : null}
                      </span>
                      {appointment.status !== "AWAITING_PAYMENT" ? (
                        <span className="flex flex-wrap gap-2">
                          <Link
                            className={buttonVariants({
                              variant: "ghost",
                              size: "sm",
                            })}
                            href={`${appointmentsHref}?${new URLSearchParams({
                              from: clinicDate(appointment.startsAt),
                              to: clinicDate(appointment.startsAt),
                              doctorId: item.staffProfileId,
                            })}`}
                          >
                            Mở lịch hẹn
                          </Link>
                          {appointment.status === "CONFIRMED" ? (
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={busy}
                              onClick={() =>
                                void offerRefund(appointment.appointmentId)
                              }
                            >
                              Cho phép hoàn tiền
                            </Button>
                          ) : null}
                          {appointment.status === "CHECKED_IN" ? (
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={busy}
                              onClick={() =>
                                setConfirmCancelCheckedInId(
                                  appointment.appointmentId,
                                )
                              }
                            >
                              Hủy lượt &amp; hoàn tiền
                            </Button>
                          ) : null}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </>
        ) : null}
      </div>

      {pending && impact ? (
        <footer className="sticky bottom-0 space-y-3 rounded-b-lg border-t bg-card p-4">
          {rejecting ? (
            <label className="block space-y-1.5 text-sm font-medium">
              <span>Lý do từ chối (bắt buộc, gửi cho nhân viên)</span>
              <Textarea
                autoFocus
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={1000}
                rows={3}
                placeholder="Ví dụ: Ngày này đã có nhiều người nghỉ, vui lòng chọn ngày khác."
              />
            </label>
          ) : null}
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <div className="flex flex-wrap justify-end gap-2">
            {rejecting ? (
              <>
                <Button
                  variant="ghost"
                  disabled={busy}
                  onClick={() => {
                    setRejecting(false);
                    setNote("");
                    setError("");
                  }}
                >
                  Hủy
                </Button>
                <Button
                  variant="destructive"
                  disabled={busy || !note.trim()}
                  onClick={() => void decide("REJECT").catch(() => undefined)}
                >
                  {busy ? "Đang gửi…" : "Gửi từ chối"}
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    setRejecting(true);
                    setError("");
                  }}
                >
                  Từ chối
                </Button>
                <Button
                  disabled={busy || !impact.canApprove}
                  onClick={() => setConfirmApprove(true)}
                >
                  Duyệt yêu cầu
                </Button>
              </>
            )}
          </div>
        </footer>
      ) : null}

      <ConfirmActionDialog
        open={confirmCancelCheckedInId !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmCancelCheckedInId(null);
        }}
        title="Hủy lượt chờ và hoàn tiền?"
        description="Bệnh nhân sẽ được rút khỏi hàng đợi phòng khám, lịch hẹn chuyển sang Đã hủy và phí khám (nếu đã thu) chuyển sang chờ hoàn tiền."
        confirmLabel="Hủy lượt & hoàn tiền"
        pendingLabel="Đang hủy lượt…"
        destructive
        onConfirm={async () => {
          if (!confirmCancelCheckedInId) return;
          await cancelCheckedInAndRefund(confirmCancelCheckedInId);
        }}
      />
      {impact ? (
        <ConfirmActionDialog
          open={confirmApprove}
          onOpenChange={setConfirmApprove}
          title="Duyệt yêu cầu này?"
          description={
            <>
              {item.staffName} sẽ được ghi nhận không làm việc trong{" "}
              {formatRange(item.startsAt, item.endsAt)}. {impact.shifts.length}{" "}
              ca và {impact.appointments.length} lịch hẹn bị ảnh hưởng; hệ thống
              không tự hủy hay chuyển, bạn cần xử lý tiếp sau khi duyệt.
            </>
          }
          confirmLabel="Duyệt yêu cầu"
          pendingLabel="Đang duyệt…"
          onConfirm={() => decide("APPROVE")}
        />
      ) : null}
    </article>
  );
}
