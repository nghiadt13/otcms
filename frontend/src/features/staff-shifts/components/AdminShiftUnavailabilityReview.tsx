"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { TablePagination } from "@/components/admin/TablePagination";
import { PageHeader } from "@/components/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { apiRequest } from "@/lib/api/client";
import { ApiError } from "@/lib/api/apiError";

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

const formatDateTime = (value: string) =>
  new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));

function errorText(error: unknown) {
  if (error instanceof ApiError && error.status === 409)
    return "Yêu cầu vừa thay đổi hoặc còn lịch hẹn/lượt khám bị ảnh hưởng. Tải lại tác động trước khi quyết định.";
  if (error instanceof ApiError && error.status === 404)
    return "Yêu cầu không còn tồn tại. Hãy tải lại danh sách.";
  return "Không thể hoàn tất thao tác. Vui lòng thử lại.";
}

export function AdminShiftUnavailabilityReview() {
  const [status, setStatus] = useState("PENDING");
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<RequestItem[]>([]);
  const [totalPages, setTotalPages] = useState(0);
  const [totalItems, setTotalItems] = useState(0);
  const [selectedId, setSelectedId] = useState("");
  const [impact, setImpact] = useState<Impact | null>(null);
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [refundSuccess, setRefundSuccess] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({
      status,
      page: String(page),
      size: "20",
    });
    apiRequest<RequestPage>(
      `/api/v1/admin/shift-unavailability-requests?${query}`,
      { signal: controller.signal },
    )
      .then((result) => {
        if (controller.signal.aborted) return;
        setItems(result.items);
        setTotalPages(result.totalPages);
        setTotalItems(result.totalItems);
        if (
          selectedId &&
          !result.items.some((item) => item.id === selectedId)
        ) {
          setSelectedId("");
          setImpact(null);
        }
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(errorText(cause));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [page, revision, selectedId, status]);

  async function inspect(item: RequestItem) {
    setSelectedId(item.id);
    setImpact(null);
    setError("");
    setBusy(true);
    try {
      setImpact(
        await apiRequest<Impact>(
          `/api/v1/admin/shift-unavailability-requests/${item.id}/impact`,
        ),
      );
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  async function decide(decision: "APPROVE" | "REJECT") {
    if (!impact) return;
    if (decision === "REJECT" && !note.trim()) {
      setError("Hãy nhập lý do từ chối để lưu lịch sử xử lý.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await apiRequest<RequestItem>(
        `/api/v1/admin/shift-unavailability-requests/${impact.request.id}/decision?decision=${decision}`,
        {
          method: "POST",
          body: JSON.stringify({
            version: impact.request.version,
            note: note.trim() || null,
          }),
        },
      );
      setImpact(null);
      setSelectedId("");
      setNote("");
      setPage(0);
      setLoading(true);
      setError("");
      setRevision((value) => value + 1);
    } catch (cause) {
      setError(errorText(cause));
      if (cause instanceof ApiError && cause.status === 409)
        void inspect(impact.request);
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
        { method: "POST" },
      );
      setRefundSuccess("Đã gửi thông báo cho phép hoàn tiền đến bệnh nhân.");
      if (impact) {
        await inspect(impact.request);
      }
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6">
      <PageHeader
        title="Duyệt báo nghỉ / báo bận"
        description="Xem ca và lịch hẹn bị ảnh hưởng trước khi duyệt. Lịch đã đặt không tự bị hủy hoặc chuyển."
      />
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <CardTitle>Hàng đợi yêu cầu</CardTitle>
            <CardDescription>
              Xem theo từng trang để theo dõi đầy đủ yêu cầu theo trạng thái.
            </CardDescription>
          </div>
          <label className="space-y-1 text-sm">
            <span className="font-medium">Trạng thái</span>
            <select
              className="h-8 min-w-44 rounded-lg border border-input bg-background px-2 text-sm"
              aria-label="Trạng thái yêu cầu"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(0);
                setSelectedId("");
                setImpact(null);
                setLoading(true);
                setError("");
              }}
            >
              <option value="PENDING">Chờ duyệt</option>
              <option value="APPROVED">Đã duyệt</option>
              <option value="REJECTED">Đã từ chối</option>
              <option value="WITHDRAWN">Đã rút</option>
            </select>
          </label>
        </CardHeader>
        <CardContent className="space-y-3">
          {loading ? (
            <p role="status" className="text-sm text-muted-foreground">
              Đang tải yêu cầu…
            </p>
          ) : null}
          {!loading && items.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Không có yêu cầu trong trạng thái này.
            </p>
          ) : null}
          {items.map((item) => (
            <article
              key={item.id}
              className="flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <strong>{item.staffName}</strong>
                  <Badge variant="outline">
                    {item.staffRole ?? "Nhân viên"}
                  </Badge>
                  <Badge
                    variant={
                      item.status === "REJECTED" ? "destructive" : "outline"
                    }
                  >
                    {item.status === "PENDING" ? "Chờ duyệt" : item.status}
                  </Badge>
                </div>
                <p className="text-sm">
                  {formatDateTime(item.startsAt)} –{" "}
                  {formatDateTime(item.endsAt)}
                </p>
                <p className="text-sm text-muted-foreground">{item.reason}</p>
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => void inspect(item)}
              >
                {selectedId === item.id ? "Đang xem…" : "Xem tác động"}
              </Button>
            </article>
          ))}
          <TablePagination
            page={page}
            totalPages={totalPages}
            totalItems={totalItems}
            onPageChange={(nextPage) => {
              setPage(nextPage);
              setLoading(true);
              setError("");
            }}
          />
        </CardContent>
      </Card>

      {impact ? (
        <Card aria-label="Tác động yêu cầu">
          <CardHeader>
            <CardTitle>Tác động đến lịch</CardTitle>
            <CardDescription>
              {impact.request.staffName} ·{" "}
              {formatDateTime(impact.request.startsAt)} –{" "}
              {formatDateTime(impact.request.endsAt)}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border p-3">
                <p className="text-sm text-muted-foreground">
                  Ca làm việc giao trong khoảng
                </p>
                <p className="mt-1 text-lg font-semibold">
                  {impact.shifts.length}
                </p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-sm text-muted-foreground">
                  Lịch hẹn còn được bảo vệ
                </p>
                <p className="mt-1 text-lg font-semibold">
                  {impact.appointments.length}
                </p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-sm text-muted-foreground">
                  Lượt khám đang thực hiện
                </p>
                <p className="mt-1 text-lg font-semibold">
                  {impact.activeCareCount}
                </p>
              </div>
            </div>
            {impact.shifts.length ? (
              <section className="space-y-1">
                <h3 className="text-sm font-semibold">Ca bị ảnh hưởng</h3>
                {impact.shifts.map((shift) => (
                  <p key={shift.id} className="text-sm text-muted-foreground">
                    {formatDateTime(shift.startsAt)} –{" "}
                    {formatDateTime(shift.endsAt)}
                    {shift.roomName ? ` · ${shift.roomName}` : ""}
                  </p>
                ))}
              </section>
            ) : null}
            {impact.appointments.length ? (
              <section className="space-y-2">
                <h3 className="text-sm font-semibold">Lịch hẹn bị ảnh hưởng</h3>
                {impact.canApprove ? (
                  <p className="text-sm text-muted-foreground">
                    Khi duyệt yêu cầu, hệ thống sẽ gửi thông báo để bệnh nhân tự
                    chọn đổi lịch hoặc hủy lịch. Nếu không có bác sĩ thay thế
                    cho lịch đã thanh toán, hãy tạo yêu cầu hoàn tiền.
                  </p>
                ) : null}
                {refundSuccess ? (
                  <p role="status" className="text-sm font-medium text-primary">
                    {refundSuccess}
                  </p>
                ) : null}
                {impact.appointments.map((appointment, index) => (
                  <div
                    key={`${appointment.startsAt}-${index}`}
                    className="space-y-2 rounded-md border p-2.5 text-sm text-muted-foreground"
                  >
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span>
                        {formatDateTime(appointment.startsAt)} –{" "}
                        {formatDateTime(appointment.occupiedUntil)} ·{" "}
                        {appointment.status} · Mã{" "}
                        <span title={appointment.appointmentId}>
                          {appointment.appointmentId.slice(0, 8)}
                        </span>
                      </span>
                      {appointment.status === "AWAITING_PAYMENT" ? (
                        <span>
                          Đang chờ thanh toán; lịch này chưa hiển thị trong danh
                          sách Admin.
                        </span>
                      ) : (
                        <>
                          <Link
                            className="font-medium text-primary underline-offset-4 hover:underline"
                            href={appointmentListHref(
                              impact.request,
                              appointment.startsAt,
                            )}
                          >
                            Mở danh sách lịch hẹn
                          </Link>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() =>
                              void offerRefund(appointment.appointmentId)
                            }
                          >
                            Thông báo cho phép hoàn tiền
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </section>
            ) : null}
            {impact.activeCareCount ? (
              <p role="alert" className="text-sm text-destructive">
                Còn lượt khám đang thực hiện trong khoảng này. Chờ hoàn tất
                trước khi duyệt.
              </p>
            ) : null}
            {!impact.canApprove && !impact.activeCareCount ? (
              <p role="alert" className="text-sm text-destructive">
                Yêu cầu hiện không thể duyệt. Vui lòng tải lại tác động.
              </p>
            ) : null}
            <label className="block space-y-1.5 text-sm font-medium">
              <span>
                Ghi chú xử lý{" "}
                {status === "PENDING"
                  ? "(bắt buộc khi từ chối)"
                  : "(không bắt buộc)"}
              </span>
              <Textarea
                aria-label="Ghi chú xử lý"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={1000}
                rows={2}
              />
            </label>
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            {impact.request.status === "PENDING" ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  disabled={busy || !impact.canApprove}
                  onClick={() => void decide("APPROVE")}
                >
                  Duyệt yêu cầu
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy || !note.trim()}
                  onClick={() => void decide("REJECT")}
                >
                  Từ chối
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
      {error && !impact ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </main>
  );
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

function appointmentListHref(request: RequestItem, startsAt: string) {
  const date = clinicDate(startsAt);
  const query = new URLSearchParams({
    from: date,
    to: date,
    doctorId: request.staffProfileId,
  });
  return `/admin/appointments?${query}`;
}
