"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  QrCode,
  RotateCcw,
} from "lucide-react";
import { PayOsQrPanel } from "@/components/billing/PayOsQrPanel";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import {
  cancelCounterQrAttempt,
  createClinicalVisitCounterQrAttempt,
  getClinicalVisitOrderPaymentItems,
  type ClinicalVisitOrderPaymentItems,
  type PayOsPaymentAttempt,
} from "@/lib/api/billingApi";
import { formatCurrencyVnd } from "@/lib/format/formatCurrencyVnd";
import { messageFromError } from "@/lib/messages/appMessages";
import { notifySuccess } from "@/lib/messages/notify";
import { cn } from "@/lib/utils";
import { queueClinicalOrdersForCashCounter } from "../api/doctorExamLiveOrders";

type DoctorPaymentMethod = "QR" | "CASH";

/**
 * Hộp thoại thanh toán chỉ định tại phòng bác sĩ:
 * - Bước chọn phương thức: hiển thị danh sách chỉ định chờ thanh toán + 2 thẻ chọn (QR / Tiền mặt) + nút Xác nhận.
 * - Bước quét QR: bố cục 2 cột cân đối (trái: mã QR lớn căn giữa & số tiền nổi bật cho bệnh nhân quét;
 *   phải: bảng chi tiết chỉ định để đối chiếu + thao tác đổi phương thức / hủy QR gọn gàng cho bác sĩ).
 */
export function ClinicalOrderPaymentDialog({
  open,
  visitId,
  onClose,
  onCompleted,
}: {
  open: boolean;
  visitId: string;
  onClose: () => void;
  onCompleted: () => void;
}) {
  const [preview, setPreview] = useState<ClinicalVisitOrderPaymentItems | null>(
    null,
  );
  const [loading, setLoading] = useState(open);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [selectedMethod, setSelectedMethod] =
    useState<DoctorPaymentMethod>("QR");
  const [qrAttempt, setQrAttempt] = useState<PayOsPaymentAttempt | null>(null);
  const [confirmingSwitchToCash, setConfirmingSwitchToCash] = useState(false);
  const [cashQueuedAt, setCashQueuedAt] = useState<string | null>(null);
  const idempotencyKey = useRef(crypto.randomUUID());

  const reloadPreview = useCallback(async () => {
    const data = await getClinicalVisitOrderPaymentItems(visitId);
    setPreview(data);
    setQrAttempt(data.resumableAttempt ?? null);
    idempotencyKey.current = crypto.randomUUID();
    setError("");
  }, [visitId]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    idempotencyKey.current = crypto.randomUUID();
    void getClinicalVisitOrderPaymentItems(visitId)
      .then((data) => {
        if (!active) return;
        setPreview(data);
        setQrAttempt(data.resumableAttempt ?? null);
        if (data.resumableAttempt) {
          idempotencyKey.current = crypto.randomUUID();
        }
        setError("");
      })
      .catch((cause) => {
        if (!active) return;
        setError(messageFromError(cause));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, visitId]);

  const pendingItems = (preview?.items ?? []).filter(
    (item) => item.status === "PENDING",
  );
  const totalAmount = (preview?.items ?? []).reduce(
    (sum, item) => sum + item.lineTotal,
    0,
  );
  const hasNewOrdersOutsideQr =
    Boolean(qrAttempt && qrAttempt.status === "PENDING") &&
    totalAmount > (qrAttempt?.amount ?? 0);

  const inSelectionStep =
    !loading &&
    !cashQueuedAt &&
    !qrAttempt &&
    Boolean(preview && preview.items.length > 0);

  const isQrView = !loading && !cashQueuedAt && Boolean(qrAttempt);
  const isQrConfirmed = qrAttempt?.status === "CONFIRMED";

  const canConfirmSelection =
    inSelectionStep &&
    !busy &&
    (selectedMethod === "CASH" ||
      (Boolean(preview?.payable) && pendingItems.length > 0));

  async function handleCreateQr() {
    if (!preview || pendingItems.length === 0) return;
    setBusy(true);
    setError("");
    try {
      const attempt = await createClinicalVisitCounterQrAttempt(
        visitId,
        pendingItems.map((item) => item.itemId),
        idempotencyKey.current,
      );
      setQrAttempt(attempt);
    } catch (cause) {
      setError(messageFromError(cause));
    } finally {
      setBusy(false);
    }
  }

  async function handleCancelOpenQr() {
    if (!qrAttempt) return;
    setBusy(true);
    setError("");
    try {
      const cancelled = await cancelCounterQrAttempt(qrAttempt.id);
      if (cancelled.status === "CONFIRMED") {
        setQrAttempt(cancelled);
        notifySuccess(
          "Mã QR cũ đã được thanh toán. Hệ thống đã chuyển các chỉ định đó vào hàng chờ cận lâm sàng.",
        );
        onCompleted();
        return;
      }
      await reloadPreview();
      setConfirmingSwitchToCash(false);
    } catch (cause) {
      setError(messageFromError(cause));
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmCashCounter() {
    setBusy(true);
    setError("");
    try {
      const result = await queueClinicalOrdersForCashCounter(visitId);
      if (result.alreadyPaid) {
        notifySuccess(
          "Các chỉ định đã được thanh toán và tự động chuyển vào hàng chờ cận lâm sàng.",
        );
        onCompleted();
        onClose();
        return;
      }
      setQrAttempt(null);
      setConfirmingSwitchToCash(false);
      setCashQueuedAt(result.queuedAt ?? new Date().toISOString());
      notifySuccess(
        "Đã chuyển bệnh nhân ra quầy lễ tân thanh toán bằng tiền mặt và xếp số thứ tự tự động.",
      );
      onCompleted();
    } catch (cause) {
      setError(messageFromError(cause));
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmSelectedMethod() {
    if (selectedMethod === "QR") {
      await handleCreateQr();
    } else {
      await handleConfirmCashCounter();
    }
  }

  const dialogTitle = cashQueuedAt
    ? "Đã chuyển ra quầy lễ tân"
    : isQrConfirmed
      ? "Thanh toán thành công"
      : isQrView
        ? "Quét mã QR thanh toán chỉ định"
        : "Thanh toán chỉ định cận lâm sàng";

  const dialogDescription = cashQueuedAt
    ? "Bệnh nhân đã được tự động xếp số thứ tự tại quầy lễ tân."
    : isQrConfirmed
      ? "Hệ thống đã xác nhận thanh toán và đẩy chỉ định vào hàng chờ."
      : isQrView
        ? "Mời bệnh nhân quét mã QR bên trái; hệ thống tự động xác nhận và chuyển phòng cận lâm sàng."
        : "Gộp toàn bộ các chỉ định đang ở trạng thái chờ thanh toán. Chọn phương thức rồi bấm Xác nhận.";

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className={cn(isQrView ? "sm:max-w-2xl" : "sm:max-w-lg")}>
        <DialogHeader>
          <DialogTitle>{dialogTitle}</DialogTitle>
          <DialogDescription>{dialogDescription}</DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="space-y-3 py-2" aria-label="Đang tải dữ liệu">
            <Skeleton className="h-24 w-full rounded-lg" />
            <div className="grid gap-2 sm:grid-cols-2">
              <Skeleton className="h-16 w-full rounded-lg" />
              <Skeleton className="h-16 w-full rounded-lg" />
            </div>
          </div>
        ) : cashQueuedAt ? (
          <div className="flex items-start gap-3 rounded-xl border border-primary/25 bg-secondary/50 p-4 text-sm">
            <CheckCircle2
              className="mt-0.5 size-5 shrink-0 text-primary"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="font-semibold text-foreground">
                Đã xếp số thứ tự tại quầy lễ tân (trả tiền mặt).
              </p>
              <p className="text-muted-foreground">
                Mời bệnh nhân ra quầy lễ tân để thanh toán tiền mặt. Sau khi thu
                tiền, hệ thống sẽ tự động đẩy vào hàng chờ phòng cận lâm sàng.
              </p>
            </div>
          </div>
        ) : qrAttempt ? (
          <div className="space-y-4">
            {hasNewOrdersOutsideQr ? (
              <div className="flex flex-col gap-3 rounded-xl border border-warning/40 bg-warning-soft/70 p-3.5 text-sm sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle
                    className="mt-0.5 size-4 shrink-0 text-warning"
                    aria-hidden="true"
                  />
                  <div className="space-y-0.5">
                    <p className="font-medium text-foreground">
                      Có chỉ định mới chưa nằm trong mã QR (
                      {formatCurrencyVnd(qrAttempt.amount)} /{" "}
                      {formatCurrencyVnd(totalAmount)})
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Hủy mã QR cũ để gộp toàn bộ chỉ định chờ thanh toán vào 1
                      mã mới.
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  className="shrink-0"
                  disabled={busy}
                  onClick={() => void handleCancelOpenQr()}
                >
                  <RotateCcw className="mr-1.5 size-4" aria-hidden="true" />
                  {busy ? "Đang hủy..." : "Hủy & gộp tất cả"}
                </Button>
              </div>
            ) : null}

            <div className="grid gap-5 md:grid-cols-12 md:items-start">
              {/* Cột trái: Vùng quét QR nổi bật, cân giữa cho bệnh nhân */}
              <div className="rounded-xl border bg-muted/30 p-5 md:col-span-6">
                <PayOsQrPanel
                  attempt={qrAttempt}
                  layout="centered"
                  qrSize={208}
                  promptText="Đưa mã QR cho bệnh nhân quét bằng ứng dụng ngân hàng. Tự động xác nhận khi nhận tiền."
                  onAttemptChange={setQrAttempt}
                  onConfirmed={() => {
                    notifySuccess(
                      "Đã nhận thanh toán QR. Bệnh nhân đã được chuyển vào hàng chờ cận lâm sàng.",
                    );
                    onCompleted();
                  }}
                />
              </div>

              {/* Cột phải: Bảng đối chiếu chỉ định + thao tác đổi phương thức cho bác sĩ */}
              <div className="flex flex-col justify-between gap-4 md:col-span-6">
                {preview && preview.items.length > 0 ? (
                  <div className="rounded-xl border bg-card">
                    <div className="border-b px-3.5 py-2.5">
                      <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                        Chi tiết thanh toán ({preview.items.length} chỉ định)
                      </p>
                    </div>
                    <ul className="max-h-48 divide-y overflow-y-auto text-sm">
                      {preview.items.map((item) => (
                        <li
                          key={item.itemId}
                          className="flex items-start justify-between gap-3 px-3.5 py-2.5"
                        >
                          <span className="text-foreground">
                            {item.serviceName}
                          </span>
                          <span className="shrink-0 font-medium tabular-nums">
                            {formatCurrencyVnd(item.lineTotal)}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <div className="flex items-center justify-between border-t bg-muted/30 px-3.5 py-2.5 text-sm font-semibold">
                      <span>Tổng cộng</span>
                      <span className="text-primary tabular-nums">
                        {formatCurrencyVnd(qrAttempt.amount)}
                      </span>
                    </div>
                  </div>
                ) : null}

                {qrAttempt.status === "PENDING" ? (
                  confirmingSwitchToCash ? (
                    <div className="space-y-3 rounded-xl border border-warning/40 bg-warning-soft/60 p-3.5 text-sm">
                      <p className="font-medium text-foreground">
                        Hủy mã QR và chuyển ra quầy trả tiền mặt?
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Nếu bệnh nhân vừa chuyển khoản xong, hệ thống vẫn tự
                        động ghi nhận đã thanh toán và không hủy giao dịch.
                      </p>
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={busy}
                          onClick={() => setConfirmingSwitchToCash(false)}
                        >
                          Quay lại
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          disabled={busy}
                          onClick={() => void handleConfirmCashCounter()}
                        >
                          {busy ? "Đang xác nhận..." : "Xác nhận ra quầy"}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2 rounded-xl border border-dashed p-3.5">
                      <p className="text-xs font-medium text-muted-foreground">
                        Bệnh nhân không chuyển khoản được?
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="w-full justify-start"
                        disabled={busy}
                        onClick={() => setConfirmingSwitchToCash(true)}
                      >
                        <Banknote className="mr-2 size-4" aria-hidden="true" />
                        Đổi sang thanh toán bằng tiền mặt
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="w-full justify-start text-destructive hover:bg-destructive/10 hover:text-destructive"
                        disabled={busy}
                        onClick={() => void handleCancelOpenQr()}
                      >
                        <RotateCcw className="mr-2 size-4" aria-hidden="true" />
                        Hủy mã QR
                      </Button>
                    </div>
                  )
                ) : null}
              </div>
            </div>
          </div>
        ) : preview && preview.items.length === 0 ? (
          <div className="rounded-lg border bg-muted/30 px-4 py-6 text-center text-sm text-muted-foreground">
            Tất cả chỉ định của lượt khám này đã được thanh toán.
          </div>
        ) : preview ? (
          <div className="space-y-4">
            <div className="rounded-xl border">
              <ul className="max-h-52 divide-y overflow-y-auto text-sm">
                {preview.items.map((item) => (
                  <li
                    key={item.itemId}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <span>{item.serviceName}</span>
                    <span className="shrink-0 font-medium tabular-nums">
                      {formatCurrencyVnd(item.lineTotal)}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="flex items-center justify-between border-t bg-muted/30 px-3.5 py-2.5 text-sm font-semibold">
                <span>
                  Tổng chờ thanh toán ({preview.items.length} chỉ định)
                </span>
                <span className="text-base text-primary tabular-nums">
                  {formatCurrencyVnd(totalAmount)}
                </span>
              </div>
            </div>

            {preview.blockedReason ? (
              <p role="alert" className="text-sm text-warning">
                {preview.blockedReason}
              </p>
            ) : null}

            <div
              role="radiogroup"
              aria-label="Phương thức thanh toán chỉ định"
              className="grid gap-2.5 sm:grid-cols-2"
            >
              <button
                type="button"
                role="radio"
                aria-checked={selectedMethod === "QR"}
                disabled={busy}
                onClick={() => setSelectedMethod("QR")}
                className={cn(
                  "flex cursor-pointer items-start gap-2.5 rounded-xl border p-3.5 text-left text-sm transition-colors motion-reduce:transition-none",
                  selectedMethod === "QR"
                    ? "border-primary bg-secondary/60 ring-1 ring-primary"
                    : "border-border hover:bg-muted/50",
                )}
              >
                <QrCode
                  className="mt-0.5 size-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-foreground">
                    Thanh toán bằng QR
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    Tạo mã QR quét ngay tại phòng khám
                  </span>
                </span>
                {selectedMethod === "QR" ? (
                  <CheckCircle2
                    className="mt-0.5 size-4 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                ) : null}
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={selectedMethod === "CASH"}
                disabled={busy}
                onClick={() => setSelectedMethod("CASH")}
                className={cn(
                  "flex cursor-pointer items-start gap-2.5 rounded-xl border p-3.5 text-left text-sm transition-colors motion-reduce:transition-none",
                  selectedMethod === "CASH"
                    ? "border-primary bg-secondary/60 ring-1 ring-primary"
                    : "border-border hover:bg-muted/50",
                )}
              >
                <Banknote
                  className="mt-0.5 size-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-foreground">
                    Thanh toán bằng tiền mặt
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    Chuyển ra quầy lễ tân & tự xếp số
                  </span>
                </span>
                {selectedMethod === "CASH" ? (
                  <CheckCircle2
                    className="mt-0.5 size-4 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                ) : null}
              </button>
            </div>
          </div>
        ) : null}

        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}

        <DialogFooter>
          {isQrConfirmed || cashQueuedAt ? (
            <Button type="button" onClick={onClose}>
              Hoàn tất
            </Button>
          ) : (
            <>
              <Button type="button" variant="outline" onClick={onClose}>
                Đóng
              </Button>
              {inSelectionStep ? (
                <Button
                  type="button"
                  disabled={!canConfirmSelection}
                  onClick={() => void handleConfirmSelectedMethod()}
                >
                  {busy
                    ? selectedMethod === "QR"
                      ? "Đang tạo mã QR..."
                      : "Đang xác nhận..."
                    : "Xác nhận"}
                </Button>
              ) : null}
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
