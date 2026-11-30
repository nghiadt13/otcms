"use client";

import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { apiDownload } from "@/lib/api/apiDownload";
import {
  getPaymentDetail,
  getPaymentReceipt,
  receiptPdfPath,
  type PaymentDetail,
} from "@/lib/api/paymentRecordsApi";
import {
  INVOICE_ITEM_STATUS_LABELS,
  invoiceSourceLabel,
  paymentChannelLabel,
} from "@/lib/domain/billingLabels";
import { formatCurrencyVnd } from "@/lib/format/formatCurrencyVnd";
import { formatDateTime } from "@/lib/format/formatDate";
import { formatAppMessage, messageFromError } from "@/lib/messages/appMessages";
import { notifyError } from "@/lib/messages/notify";

export function PaymentDetailDialog({
  paymentId,
  patientCode,
  sourceType,
  mode,
  onClose,
}: {
  paymentId: string;
  patientCode?: string | null;
  sourceType?: string | null;
  mode: "detail" | "receipt";
  onClose: () => void;
}) {
  const [detail, setDetail] = useState<PaymentDetail | null>(null);
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = mode === "receipt" ? getPaymentReceipt : getPaymentDetail;
    load(paymentId)
      .then((result) => {
        if (!cancelled) {
          setDetail(result);
          setError("");
        }
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(messageFromError(cause));
      });
    return () => {
      cancelled = true;
    };
  }, [mode, paymentId]);

  async function downloadPdf() {
    setDownloading(true);
    try {
      await apiDownload(receiptPdfPath(paymentId));
    } catch (cause) {
      notifyError(cause);
    } finally {
      setDownloading(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {mode === "receipt" ? "Chi tiết biên lai" : "Chi tiết thanh toán"}
          </DialogTitle>
          <DialogDescription>
            Thông tin hóa đơn và các khoản đã thu.
          </DialogDescription>
        </DialogHeader>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : detail === null ? (
          <p role="status" className="text-sm text-muted-foreground">
            Đang tải chi tiết thanh toán…
          </p>
        ) : (
          <div className="space-y-4">
            <dl className="divide-y rounded-lg border px-3">
              <Info label="Hóa đơn">{detail.invoiceNumber}</Info>
              <Info label="Loại hóa đơn">{invoiceSourceLabel(sourceType)}</Info>
              <Info label="Mã bệnh nhân">{patientCode ?? "—"}</Info>
              <Info label="Bệnh nhân">{detail.patientName ?? "—"}</Info>
              <Info label="Hình thức">
                {paymentChannelLabel(detail.channel)}
              </Info>
              <Info label="Số tiền">{formatCurrencyVnd(detail.amount)}</Info>
              <Info label="Thời gian nộp tiền">
                {formatDateTime(detail.confirmedAt)}
              </Info>
              {detail.receivedByName ? (
                <Info label="Người thu">{detail.receivedByName}</Info>
              ) : null}
              {detail.providerTransactionReference ? (
                <Info label="Mã giao dịch PayOS">
                  {detail.providerTransactionReference}
                </Info>
              ) : null}
            </dl>
            <div>
              <h3 className="mb-2 font-medium">Khoản thu</h3>
              <ul className="divide-y rounded-lg border">
                {detail.items.map((item) => (
                  <li
                    className="flex items-start justify-between gap-4 px-3 py-2"
                    key={item.itemId}
                  >
                    <span className="min-w-0">
                      <span className="block break-words">
                        {item.description}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {item.quantity} × {formatCurrencyVnd(item.unitPrice)} ·{" "}
                        {INVOICE_ITEM_STATUS_LABELS[item.status]}
                      </span>
                    </span>
                    <span className="shrink-0 tabular-nums">
                      {formatCurrencyVnd(item.lineTotal)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            {mode === "receipt" ? (
              <p className="text-xs text-muted-foreground">
                {formatAppMessage("MSG-93")}
              </p>
            ) : null}
          </div>
        )}
        {mode === "receipt" && detail ? (
          <DialogFooter>
            <>
              <Button variant="outline" onClick={() => window.print()}>
                In biên lai
              </Button>
              <Button disabled={downloading} onClick={() => void downloadPdf()}>
                {downloading ? "Đang tải..." : "Tải PDF"}
              </Button>
            </>
          </DialogFooter>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 py-2 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words font-medium">{children}</dd>
    </div>
  );
}
