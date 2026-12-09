"use client";

import { useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Button } from "@/components/ui/button";
import {
  getPayOsAttempt,
  reconcilePayOsAttempt,
  type PayOsPaymentAttempt,
} from "@/lib/api/billingApi";
import { formatCurrencyVnd } from "@/lib/format/formatCurrencyVnd";
import { messageFromError } from "@/lib/messages/appMessages";

const POLL_INTERVAL_MS = 5_000;

/**
 * Mã QR PayOS đưa cho bệnh nhân quét (kênh COUNTER_QR — dùng chung cho quầy lễ tân và phòng bác sĩ).
 * BE quyết định trạng thái: màn chỉ đọc lại và báo. Khi CONFIRMED gọi `onConfirmed` với mã lần thanh toán.
 */
export function PayOsQrPanel({
  attempt: initial,
  onConfirmed,
  onAttemptChange,
  promptText,
  layout = "default",
  qrSize = 192,
}: {
  attempt: PayOsPaymentAttempt;
  onConfirmed: (paymentId: string) => void;
  onAttemptChange?: (attempt: PayOsPaymentAttempt) => void;
  promptText?: string;
  layout?: "default" | "centered";
  qrSize?: number;
}) {
  const [attempt, setAttempt] = useState(initial);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const confirmed = useRef(false);

  useEffect(() => {
    onAttemptChange?.(attempt);
  }, [attempt, onAttemptChange]);

  useEffect(() => {
    if (attempt.status !== "PENDING" || confirmed.current) return;
    const timer = window.setTimeout(() => {
      void getPayOsAttempt(attempt.id)
        .then((latest) => {
          setAttempt(latest);
          setError("");
        })
        .catch((cause: unknown) => setError(messageFromError(cause)));
    }, POLL_INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [attempt]);

  useEffect(() => {
    if (attempt.status !== "CONFIRMED" || confirmed.current) return;
    confirmed.current = true;
    onConfirmed(attempt.id);
  }, [attempt, onConfirmed]);

  async function checkNow() {
    setBusy(true);
    setError("");
    try {
      setAttempt(await reconcilePayOsAttempt(attempt.id));
    } catch (cause) {
      setError(messageFromError(cause));
    } finally {
      setBusy(false);
    }
  }

  if (attempt.status === "CONFIRMED") {
    return (
      <div
        role="status"
        className={
          layout === "centered"
            ? "flex flex-col items-center gap-2 rounded-lg bg-success-soft px-4 py-6 text-center text-success"
            : "text-sm font-medium text-success"
        }
      >
        <p className="text-base font-semibold">
          Đã nhận thanh toán {formatCurrencyVnd(attempt.amount)}.
        </p>
        {layout === "centered" ? (
          <p className="text-xs text-muted-foreground">
            Các chỉ định đã được tự động chuyển vào hàng chờ phòng cận lâm sàng.
          </p>
        ) : null}
      </div>
    );
  }

  if (attempt.status !== "PENDING") {
    return (
      <div className="space-y-3">
        <p role="alert" className="text-sm text-destructive">
          {attempt.status === "RECONCILIATION_REQUIRED"
            ? "Giao dịch cần đối soát với PayOS trước khi thu lại. Không thu thêm khoản này."
            : "Mã QR đã hết hiệu lực hoặc không thu được. Có thể tạo mã mới để thử lại."}
        </p>
        {attempt.status === "RECONCILIATION_REQUIRED" ? (
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => void checkNow()}
          >
            {busy ? "Đang đối soát..." : "Đối soát với PayOS"}
          </Button>
        ) : null}
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  if (layout === "centered") {
    return (
      <div className="flex flex-col items-center gap-3 text-center">
        <div className="inline-flex items-center gap-2 rounded-full bg-secondary px-3 py-1 text-xs font-medium text-primary">
          <span
            className="size-2 rounded-full bg-primary motion-safe:animate-pulse"
            aria-hidden="true"
          />
          Đang chờ bệnh nhân quét mã
        </div>

        <p className="text-2xl font-bold tracking-tight text-primary tabular-nums">
          {formatCurrencyVnd(attempt.amount)}
        </p>

        {attempt.qrCode ? (
          <div className="rounded-xl border border-border bg-white p-4 shadow-sm">
            <QRCodeSVG value={attempt.qrCode} size={qrSize} />
          </div>
        ) : null}

        <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">
          {promptText ??
            "Đưa mã QR cho bệnh nhân quét bằng ứng dụng ngân hàng. Hệ thống tự động cập nhật khi PayOS xác nhận."}
        </p>

        {error ? (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        ) : null}

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => void checkNow()}
        >
          {busy ? "Đang kiểm tra..." : "Kiểm tra trạng thái"}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm">
        {promptText ?? (
          <>
            Đưa mã QR cho khách quét bằng ứng dụng ngân hàng. Số tiền{" "}
            <strong>{formatCurrencyVnd(attempt.amount)}</strong>. Khoản chỉ
            chuyển sang đã thanh toán khi PayOS xác nhận.
          </>
        )}
      </p>
      {attempt.qrCode ? (
        <div className="inline-block rounded-lg border bg-white p-3">
          <QRCodeSVG value={attempt.qrCode} size={qrSize} />
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <div>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => void checkNow()}
        >
          {busy ? "Đang kiểm tra..." : "Kiểm tra trạng thái"}
        </Button>
      </div>
    </div>
  );
}
