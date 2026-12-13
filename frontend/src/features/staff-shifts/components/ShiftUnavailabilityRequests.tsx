"use client";

import { useEffect, useState } from "react";
import { CalendarClock, ClipboardList, RotateCcw, Send } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { StatusBadge, type StatusTone } from "@/components/admin/StatusBadge";
import { TablePagination } from "@/components/admin/TablePagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiRequest } from "@/lib/api/client";
import { formatDateTime } from "@/lib/format/formatDate";
import { messageFromError } from "@/lib/messages/appMessages";
import { cn } from "@/lib/utils";

type RequestItem = {
  id: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "WITHDRAWN";
  reason: string;
  startsAt: string;
  endsAt: string;
  createdAt: string;
  resolutionNote: string | null;
  version: number;
};

type StatusFilter = "ALL" | RequestItem["status"];

type StatusCounts = {
  pending: number;
  approved: number;
  rejected: number;
  withdrawn: number;
};

type MinePageResponse = {
  items: RequestItem[];
  page?: number;
  size?: number;
  totalItems?: number;
  totalPages?: number;
  counts?: StatusCounts;
};

const PAGE_SIZE = 5;

const FILTER_TABS: { value: StatusFilter; label: string }[] = [
  { value: "ALL", label: "Tất cả" },
  { value: "PENDING", label: "Chờ admin duyệt" },
  { value: "APPROVED", label: "Đã duyệt" },
  { value: "REJECTED", label: "Đã từ chối" },
  { value: "WITHDRAWN", label: "Đã rút" },
];

const labels: Record<RequestItem["status"], string> = {
  PENDING: "Chờ admin duyệt",
  APPROVED: "Đã duyệt",
  REJECTED: "Đã từ chối",
  WITHDRAWN: "Đã rút",
};
const tones: Record<RequestItem["status"], StatusTone> = {
  PENDING: "warning",
  APPROVED: "success",
  REJECTED: "danger",
  WITHDRAWN: "neutral",
};

function formatInterval(start: string, end: string) {
  const formatter = new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    dateStyle: "medium",
    timeStyle: "short",
  });
  return `${formatter.format(new Date(start))} – ${formatter.format(new Date(end))}`;
}

function clinicInstant(value: string) {
  return new Date(`${value}:00+07:00`);
}

function errorText(error: unknown) {
  return messageFromError(error);
}

export function ShiftUnavailabilityRequests({
  title = "Báo nghỉ / báo bận",
  variant = "default",
}: {
  title?: string;
  variant?: "default" | "doctor";
} = {}) {
  const doctorView = variant === "doctor";
  const Container = doctorView ? "div" : "main";
  const [items, setItems] = useState<RequestItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [page, setPage] = useState(0);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [counts, setCounts] = useState<StatusCounts | null>(null);
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({
      page: String(page),
      size: String(PAGE_SIZE),
    });
    if (statusFilter !== "ALL") {
      params.set("status", statusFilter);
    }
    apiRequest<MinePageResponse>(
      `/api/v1/me/shift-unavailability-requests?${params.toString()}`,
      { signal: controller.signal },
    )
      .then((result) => {
        if (controller.signal.aborted) return;
        setItems(result.items);
        setTotalItems(result.totalItems ?? result.items.length);
        setTotalPages(result.totalPages ?? (result.items.length > 0 ? 1 : 0));
        if (result.counts) setCounts(result.counts);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(errorText(cause));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [revision, statusFilter, page]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!startsAt || !endsAt || !reason.trim()) {
      setError("Hãy nhập đủ thời gian bắt đầu, kết thúc và lý do.");
      return;
    }
    if (clinicInstant(startsAt) >= clinicInstant(endsAt)) {
      setError("Thời gian kết thúc phải sau thời gian bắt đầu.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await apiRequest<RequestItem>(
        "/api/v1/me/shift-unavailability-requests",
        {
          method: "POST",
          body: JSON.stringify({
            startsAt: clinicInstant(startsAt).toISOString(),
            endsAt: clinicInstant(endsAt).toISOString(),
            reason: reason.trim(),
          }),
        },
      );
      setStartsAt("");
      setEndsAt("");
      setReason("");
      setLoading(true);
      setError("");
      if (statusFilter !== "ALL" && statusFilter !== "PENDING") {
        setStatusFilter("ALL");
      }
      setPage(0);
      setRevision((value) => value + 1);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setSaving(false);
    }
  }

  async function withdraw(item: RequestItem) {
    setSaving(true);
    setError("");
    try {
      await apiRequest<RequestItem>(
        `/api/v1/me/shift-unavailability-requests/${item.id}/withdraw`,
        { method: "POST", body: JSON.stringify({ version: item.version }) },
      );
      setRevision((value) => value + 1);
    } catch (cause) {
      setError(errorText(cause));
      setRevision((value) => value + 1);
    } finally {
      setSaving(false);
    }
  }

  function countForTab(tab: StatusFilter): number | null {
    if (!counts) return null;
    if (tab === "ALL") {
      return (
        counts.pending + counts.approved + counts.rejected + counts.withdrawn
      );
    }
    if (tab === "PENDING") return counts.pending;
    if (tab === "APPROVED") return counts.approved;
    if (tab === "REJECTED") return counts.rejected;
    return counts.withdrawn;
  }

  return (
    <Container
      className={cn(
        "mx-auto w-full max-w-6xl space-y-6",
        doctorView && "@container min-w-0",
      )}
    >
      <PageHeader
        title={title}
        description="Gửi khoảng thời gian bạn không thể làm việc và theo dõi quyết định của quản trị viên."
      />
      <div className="grid gap-6 lg:grid-cols-[24rem_1fr] lg:items-start">
        <Card className="lg:sticky lg:top-6">
          <CardHeader className={doctorView ? "gap-2 border-b" : undefined}>
            <CardTitle className="flex items-center gap-2">
              <CalendarClock aria-hidden className="size-5 text-primary" />
              {doctorView ? (
                <h2 className="font-semibold">Tạo yêu cầu nghỉ</h2>
              ) : (
                "Tạo yêu cầu"
              )}
            </CardTitle>
            <CardDescription>
              Yêu cầu đang chờ duyệt sẽ tạm ẩn giờ đặt lịch khám của bác sĩ
              trong khoảng đã gửi.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form className="space-y-4" onSubmit={submit}>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
                <label
                  className={cn(
                    "space-y-1.5 text-sm font-medium",
                    doctorView && "block min-w-0",
                  )}
                >
                  <span>Bắt đầu</span>
                  <Input
                    aria-label="Bắt đầu"
                    type="datetime-local"
                    className={doctorView ? "h-11" : undefined}
                    value={startsAt}
                    onChange={(event) => setStartsAt(event.target.value)}
                    required
                  />
                </label>
                <label
                  className={cn(
                    "space-y-1.5 text-sm font-medium",
                    doctorView && "block min-w-0",
                  )}
                >
                  <span>Kết thúc</span>
                  <Input
                    aria-label="Kết thúc"
                    type="datetime-local"
                    className={doctorView ? "h-11" : undefined}
                    value={endsAt}
                    onChange={(event) => setEndsAt(event.target.value)}
                    required
                  />
                </label>
              </div>
              <label className="block space-y-1.5 text-sm font-medium">
                <span>Lý do</span>
                <Textarea
                  aria-label="Lý do"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  maxLength={1000}
                  rows={3}
                  required
                />
              </label>
              {error ? (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              ) : null}
              <Button
                type="submit"
                disabled={saving}
                className={doctorView ? "h-11" : undefined}
              >
                {doctorView ? <Send aria-hidden /> : null}
                {saving
                  ? "Đang gửi…"
                  : doctorView
                    ? "Gửi yêu cầu nghỉ"
                    : "Gửi yêu cầu"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card
          className={cn(
            "min-w-0",
            doctorView && "overflow-visible bg-transparent py-0 ring-0",
          )}
        >
          <CardHeader className={cn("space-y-3", doctorView && "px-0")}>
            <div>
              <CardTitle>
                {doctorView ? (
                  <h2 className="text-lg font-semibold">Yêu cầu của tôi</h2>
                ) : (
                  "Yêu cầu của tôi"
                )}
              </CardTitle>
              <CardDescription>
                Yêu cầu chờ admin duyệt luôn được ưu tiên lên đầu. Chỉ yêu cầu
                đang chờ mới có thể rút.
              </CardDescription>
            </div>
            <div
              role="tablist"
              aria-label="Lọc trạng thái yêu cầu"
              className="flex flex-wrap gap-1.5"
            >
              {FILTER_TABS.map((tab) => {
                const active = statusFilter === tab.value;
                const tabCount = countForTab(tab.value);
                return (
                  <button
                    key={tab.value}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setStatusFilter(tab.value);
                      setPage(0);
                      setLoading(true);
                    }}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors",
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-card text-foreground hover:bg-muted",
                    )}
                  >
                    <span>{tab.label}</span>
                    {tabCount !== null ? (
                      <span
                        className={cn(
                          "rounded-full px-1.5 py-0.5 text-xs tabular-nums",
                          active
                            ? "bg-primary-foreground/20 text-primary-foreground"
                            : "bg-muted text-muted-foreground",
                        )}
                      >
                        {tabCount}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </CardHeader>
          <CardContent className={cn("space-y-3", doctorView && "px-0")}>
            {loading ? (
              <p role="status" className="text-sm text-muted-foreground">
                Đang tải yêu cầu…
              </p>
            ) : null}
            {!loading && items.length === 0 ? (
              <p
                className={cn(
                  "text-sm text-muted-foreground",
                  doctorView &&
                    "flex items-center gap-3 rounded-xl border bg-card p-4",
                )}
              >
                {doctorView ? (
                  <ClipboardList
                    aria-hidden
                    className="size-5 shrink-0 text-primary"
                  />
                ) : null}
                {statusFilter === "ALL"
                  ? "Bạn chưa gửi yêu cầu nào."
                  : "Không có yêu cầu nào trong trạng thái này."}
              </p>
            ) : null}
            <ul className="space-y-3">
              {items.map((item) => (
                <li
                  key={item.id}
                  className={cn(
                    "flex flex-col gap-3 rounded-lg border p-4",
                    doctorView
                      ? "rounded-xl bg-card @2xl:flex-row @2xl:items-start @2xl:justify-between"
                      : "sm:flex-row sm:items-start sm:justify-between",
                  )}
                >
                  <div
                    className={cn(
                      "space-y-2",
                      doctorView && "min-w-0 wrap-anywhere",
                    )}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      {doctorView ? (
                        <>
                          <div className="flex min-w-0 items-start gap-2 text-sm font-semibold text-primary tabular-nums">
                            <CalendarClock
                              aria-hidden
                              className="mt-0.5 size-4 shrink-0"
                            />
                            <span>
                              <time dateTime={item.startsAt}>
                                {formatDateTime(item.startsAt)}
                              </time>
                              {" – "}
                              <time dateTime={item.endsAt}>
                                {formatDateTime(item.endsAt)}
                              </time>
                            </span>
                          </div>
                          <StatusBadge tone={tones[item.status]}>
                            {labels[item.status]}
                          </StatusBadge>
                        </>
                      ) : (
                        <>
                          <Badge
                            variant={
                              item.status === "REJECTED"
                                ? "destructive"
                                : "outline"
                            }
                          >
                            {labels[item.status]}
                          </Badge>
                          <time className="text-sm text-muted-foreground">
                            {formatInterval(item.startsAt, item.endsAt)}
                          </time>
                        </>
                      )}
                    </div>
                    <p className="text-sm">
                      {doctorView ? (
                        <span className="font-medium">Lý do: </span>
                      ) : null}
                      {item.reason}
                    </p>
                    {item.resolutionNote ? (
                      <p className="text-sm text-muted-foreground">
                        Phản hồi: {item.resolutionNote}
                      </p>
                    ) : null}
                  </div>
                  {item.status === "PENDING" ? (
                    <Button
                      type="button"
                      variant="outline"
                      className={
                        doctorView
                          ? "h-10 self-end text-primary @2xl:self-start"
                          : undefined
                      }
                      disabled={saving}
                      onClick={() => void withdraw(item)}
                    >
                      <RotateCcw aria-hidden />
                      Rút yêu cầu
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
            <TablePagination
              page={page}
              totalItems={totalItems}
              totalPages={totalPages}
              onPageChange={(nextPage) => {
                setPage(nextPage);
                setLoading(true);
              }}
            />
            {error && !loading ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setLoading(true);
                  setError("");
                  setRevision((value) => value + 1);
                }}
              >
                Tải lại
              </Button>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </Container>
  );
}
