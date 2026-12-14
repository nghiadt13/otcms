"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock, RefreshCw, Ticket } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { messageFromError } from "@/lib/messages/appMessages";
import {
  COUNTER_SERVICE_TYPE_LABELS,
  getPublicWalkInTicketStatus,
  issuePublicWalkInTicket,
  type CounterServiceType,
  type PublicWalkInTicket,
} from "../api/publicWalkInApi";

const STORAGE_KEY = "otcms_walk_in_ticket_v1";

type StoredTicket = {
  ticketToken: string;
  clinicDate: string;
};

function todayClinicDate() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date());
}

function readStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredTicket;
    if (parsed.clinicDate !== todayClinicDate() || !parsed.ticketToken) {
      window.localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return parsed.ticketToken;
  } catch {
    return null;
  }
}

function saveStoredToken(ticket: PublicWalkInTicket) {
  try {
    const value: StoredTicket = {
      ticketToken: ticket.ticketToken,
      clinicDate: ticket.clinicDate,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors in private browsing.
  }
}

function clearStoredToken() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}

const STATUS_META: Record<
  PublicWalkInTicket["status"],
  { label: string; tone: "default" | "secondary" | "outline" | "destructive" }
> = {
  WAITING: { label: "Đang chờ gọi", tone: "secondary" },
  CALLED: {
    label: "Đang được gọi — vui lòng vào quầy lễ tân",
    tone: "default",
  },
  ABSENT: { label: "Vắng mặt — vui lòng báo lại lễ tân", tone: "destructive" },
  LEFT_RECEPTION: { label: "Đã tiếp nhận xong", tone: "outline" },
};

export function PublicWalkInTicketPage() {
  const params = useSearchParams();
  const proof = params.get("proof") ?? "";
  const [displayName, setDisplayName] = useState("");
  const [phone, setPhone] = useState("");
  const [serviceType, setServiceType] = useState<CounterServiceType>("BOOKING");
  const [ticket, setTicket] = useState<PublicWalkInTicket | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const refreshStatus = useCallback(async (token: string) => {
    try {
      const updated = await getPublicWalkInTicketStatus(token);
      setTicket(updated);
      setError("");
      if (updated.status === "LEFT_RECEPTION") {
        clearStoredToken();
      }
    } catch {
      clearStoredToken();
      setTicket(null);
    }
  }, []);

  useEffect(() => {
    const storedToken = readStoredToken();
    const timer = window.setTimeout(() => {
      if (!storedToken) {
        setLoading(false);
        return;
      }
      void refreshStatus(storedToken).finally(() => setLoading(false));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [refreshStatus]);

  useEffect(() => {
    if (!ticket || ticket.status === "LEFT_RECEPTION") return;
    const interval = window.setInterval(() => {
      void refreshStatus(ticket.ticketToken);
    }, 10_000);
    return () => window.clearInterval(interval);
  }, [ticket, refreshStatus]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!proof) {
      setError(
        "Mã QR không hợp lệ hoặc đã hết hạn. Vui lòng quét lại mã QR tại quầy lễ tân.",
      );
      return;
    }
    if (!displayName.trim()) {
      setError("Vui lòng nhập họ và tên.");
      return;
    }
    if (!phone.trim()) {
      setError("Vui lòng nhập số điện thoại.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const created = await issuePublicWalkInTicket({
        proof,
        displayName,
        phone,
        serviceType,
      });
      saveStoredToken(created);
      setTicket(created);
    } catch (cause) {
      setError(messageFromError(cause));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-md flex-col justify-center px-4 py-10">
      <section className="space-y-6 rounded-2xl border bg-card p-6 shadow-sm">
        <header className="space-y-2 text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Ticket className="size-6" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-semibold text-foreground">
            Lấy số thứ tự khám bệnh
          </h1>
          <p className="text-sm text-muted-foreground">
            Không cần đăng nhập. Lấy số xong vui lòng ngồi chờ tại sảnh để lễ
            tân gọi tên hoặc số thứ tự.
          </p>
        </header>

        {loading ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Đang kiểm tra số thứ tự hiện tại…
          </p>
        ) : ticket ? (
          <div className="space-y-5 text-center">
            <div className="rounded-xl border bg-muted/40 px-4 py-6">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Số thứ tự của bạn
              </p>
              <p className="mt-1 text-6xl font-bold tabular-nums text-primary">
                {ticket.queueNumber}
              </p>
              {ticket.displayName && (
                <p className="mt-2 text-sm font-medium text-foreground">
                  {ticket.displayName}
                </p>
              )}
              {ticket.phone && (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  SĐT: {ticket.phone}
                </p>
              )}
              {ticket.serviceType && (
                <p className="mt-1 text-xs font-medium text-foreground">
                  {COUNTER_SERVICE_TYPE_LABELS[ticket.serviceType]}
                </p>
              )}
              <div className="mt-4 flex justify-center">
                <Badge variant={STATUS_META[ticket.status].tone}>
                  {STATUS_META[ticket.status].label}
                </Badge>
              </div>
            </div>

            {ticket.status === "WAITING" && (
              <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                <Clock className="size-4" aria-hidden="true" />
                <span>
                  Đang có{" "}
                  <strong className="text-foreground">
                    {ticket.aheadCount}
                  </strong>{" "}
                  lượt chờ phía trước
                </span>
              </div>
            )}

            {ticket.status === "LEFT_RECEPTION" && (
              <div className="flex items-center justify-center gap-2 text-sm text-primary">
                <CheckCircle2 className="size-4" aria-hidden="true" />
                <span>Hồ sơ của bạn đã được lễ tân tiếp nhận.</span>
              </div>
            )}

            <div className="flex flex-col gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => void refreshStatus(ticket.ticketToken)}
              >
                <RefreshCw className="mr-2 size-4" aria-hidden="true" />
                Cập nhật trạng thái
              </Button>
              {ticket.status === "LEFT_RECEPTION" && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    clearStoredToken();
                    setTicket(null);
                  }}
                >
                  Lấy số mới
                </Button>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="walk-in-display-name"
                className="text-sm font-medium text-foreground"
              >
                Họ và tên <span className="text-destructive">*</span>
              </label>
              <Input
                id="walk-in-display-name"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={120}
                placeholder="Ví dụ: Nguyễn Văn A"
                autoComplete="name"
              />
              <p className="text-xs text-muted-foreground">
                Nhập tên giúp lễ tân gọi dễ hơn khi đến lượt.
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="walk-in-phone"
                className="text-sm font-medium text-foreground"
              >
                Số điện thoại <span className="text-destructive">*</span>
              </label>
              <Input
                id="walk-in-phone"
                type="tel"
                inputMode="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                maxLength={20}
                placeholder="Ví dụ: 0901234567"
                autoComplete="tel"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="walk-in-service-type"
                className="text-sm font-medium text-foreground"
              >
                Loại dịch vụ
              </label>
              <select
                id="walk-in-service-type"
                value={serviceType}
                onChange={(e) =>
                  setServiceType(e.target.value as CounterServiceType)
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

            {!proof && (
              <p role="alert" className="text-sm text-destructive">
                Vui lòng quét mã QR tại quầy lễ tân để mở trang lấy số hợp lệ.
              </p>
            )}

            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}

            <Button
              type="submit"
              className="w-full"
              disabled={submitting || !proof}
            >
              {submitting ? "Đang cấp số…" : "Lấy số thứ tự"}
            </Button>
          </form>
        )}
      </section>
    </main>
  );
}
