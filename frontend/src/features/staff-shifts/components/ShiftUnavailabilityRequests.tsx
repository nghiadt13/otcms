"use client";

import { useEffect, useState } from "react";
import { CalendarClock, RotateCcw } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiRequest } from "@/lib/api/client";
import { ApiError } from "@/lib/api/apiError";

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

export function ShiftUnavailabilityRequests() {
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
    <main className="mx-auto w-full max-w-5xl space-y-6">
      <PageHeader
        title="Báo nghỉ / báo bận"
        description="Gửi khoảng thời gian bạn không thể làm việc và theo dõi quyết định của quản trị viên."
      />
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarClock aria-hidden className="size-5 text-primary" />
            Tạo yêu cầu
          </CardTitle>
          <CardDescription>
            Yêu cầu đang chờ duyệt sẽ tạm ẩn giờ đặt lịch khám của bác sĩ trong
            khoảng đã gửi.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={submit}>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-1.5 text-sm font-medium">
                <span>Bắt đầu</span>
                <Input
                  aria-label="Bắt đầu"
                  type="datetime-local"
                  value={startsAt}
                  onChange={(event) => setStartsAt(event.target.value)}
                  required
                />
              </label>
              <label className="space-y-1.5 text-sm font-medium">
                <span>Kết thúc</span>
                <Input
                  aria-label="Kết thúc"
                  type="datetime-local"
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
            <Button type="submit" disabled={saving}>
              {saving ? "Đang gửi…" : "Gửi yêu cầu"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Yêu cầu của tôi</CardTitle>
          <CardDescription>
            Chỉ yêu cầu đang chờ mới có thể rút.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {loading ? (
            <p role="status" className="text-sm text-muted-foreground">
              Đang tải yêu cầu…
            </p>
          ) : null}
          {!loading && items.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Bạn chưa gửi yêu cầu nào.
            </p>
          ) : null}
          {items.map((item) => (
            <article
              key={item.id}
              className="flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant={
                      item.status === "REJECTED" ? "destructive" : "outline"
                    }
                  >
                    {labels[item.status]}
                  </Badge>
                  <time className="text-sm text-muted-foreground">
                    {formatInterval(item.startsAt, item.endsAt)}
                  </time>
                </div>
                <p className="text-sm">{item.reason}</p>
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
                  disabled={saving}
                  onClick={() => void withdraw(item)}
                >
                  <RotateCcw aria-hidden />
                  Rút yêu cầu
                </Button>
              ) : null}
            </article>
          ))}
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
    </main>
  );
}
