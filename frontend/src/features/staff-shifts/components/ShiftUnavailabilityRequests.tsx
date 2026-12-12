"use client";

import { useEffect, useState } from "react";
import { CalendarClock, ClipboardList, RotateCcw, Send } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { StatusBadge, type StatusTone } from "@/components/admin/StatusBadge";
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
import { ApiError } from "@/lib/api/apiError";
import { formatDateTime } from "@/lib/format/formatDate";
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
  if (error instanceof ApiError && error.status === 409)
    return "Yêu cầu trùng với một khoảng báo nghỉ/báo bận khác hoặc vừa được cập nhật. Tải lại danh sách để kiểm tra.";
  if (error instanceof ApiError && error.status === 400)
    return "Khoảng thời gian hoặc lý do chưa hợp lệ. Hãy kiểm tra lại thông tin.";
  return "Không thể hoàn tất yêu cầu. Vui lòng thử lại.";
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
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<{ items: RequestItem[] }>(
      "/api/v1/me/shift-unavailability-requests",
      { signal: controller.signal },
    )
      .then((result) => {
        if (!controller.signal.aborted) setItems(result.items);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(errorText(cause));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [revision]);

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

  return (
    <Container
      className={cn(
        "mx-auto w-full max-w-5xl space-y-6",
        doctorView && "@container min-w-0",
      )}
    >
      <PageHeader
        title={title}
        description="Gửi khoảng thời gian bạn không thể làm việc và theo dõi quyết định của quản trị viên."
      />
      <Card>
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
            Yêu cầu đang chờ duyệt sẽ tạm ẩn giờ đặt lịch khám của bác sĩ trong
            khoảng đã gửi.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={submit}>
            <div
              className={cn(
                "grid gap-4",
                doctorView ? "@xl:grid-cols-2" : "sm:grid-cols-2",
              )}
            >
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
        className={
          doctorView ? "overflow-visible bg-transparent py-0 ring-0" : undefined
        }
      >
        <CardHeader className={doctorView ? "px-0" : undefined}>
          <CardTitle>
            {doctorView ? (
              <h2 className="text-lg font-semibold">Yêu cầu của tôi</h2>
            ) : (
              "Yêu cầu của tôi"
            )}
          </CardTitle>
          <CardDescription>
            Chỉ yêu cầu đang chờ mới có thể rút.
          </CardDescription>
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
              Bạn chưa gửi yêu cầu nào.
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
    </Container>
  );
}
