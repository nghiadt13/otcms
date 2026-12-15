"use client";

import { ArrowLeft, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { publicButtonClass } from "@/components/brand/publicButtonStyles";
import { PortalPageHeader } from "@/components/patient/PortalPageHeader";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrencyVnd } from "@/lib/format/formatCurrencyVnd";
import { formatAppMessage } from "@/lib/messages/appMessages";
import { PATIENT_ROUTES } from "@/lib/routes/patientRoutes";
import { cn } from "@/lib/utils";
import {
  clearPayOsIdempotencyKey,
  clearPayOsIdempotencyKeyForAppointment,
  createAppointmentInvoice,
  createPayOsAttempt,
  getBillingInvoice,
  getPayOsAttempt,
  InvoiceNotPayableError,
  payOsIdempotencyKey,
  reconcilePayOsAttempt,
  type BillingInvoice,
  type PayOsPaymentAttempt,
} from "../../api/payOsPaymentApi";
import { PayOsInvoiceCard } from "./PayOsInvoiceCard";
import { PayOsInvoiceVoidNotice } from "./PayOsInvoiceVoidNotice";
import { PayOsPaidCard } from "./PayOsPaidCard";
import { PayOsQrCard } from "./PayOsQrCard";
import { PayOsTransferDetails } from "./PayOsTransferDetails";

const POLL_INTERVAL_MS = 5_000;

function isTerminal(status: PayOsPaymentAttempt["status"]): boolean {
  return status !== "PENDING";
}

function isExpired(expiresAt: string | null): boolean {
  return expiresAt !== null && Date.parse(expiresAt) <= Date.now();
}

function msUntilExpiry(expiresAt: string | null): number {
  return expiresAt === null
    ? 0
    : Math.max(0, Date.parse(expiresAt) - Date.now());
}

export function AppointmentPayOsPayment({
  appointmentId,
  invoiceId,
  onFinish,
}: {
  appointmentId?: string;
  invoiceId?: string;
  /**
   * Có thì component chạy "nhúng" trong bước thanh toán của wizard đặt lịch: không vẽ tiêu đề
   * trang, bỏ các link rời trang và gọi `onFinish({ paid: true })` khi đã thanh toán xong.
   */
  onFinish?: (result: { paid: boolean }) => void;
}) {
  const embedded = onFinish !== undefined;
  const appointmentMode =
    invoiceId === undefined && appointmentId !== undefined;
  const [invoice, setInvoice] = useState<BillingInvoice | null>(null);
  const [attempt, setAttempt] = useState<PayOsPaymentAttempt | null>(null);
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const [creatingAttempt, setCreatingAttempt] = useState(false);
  // BE đã từ chối thanh toán (hóa đơn VOID / INVOICE_NOT_PAYABLE): không còn tạo mã được nữa.
  const [notPayable, setNotPayable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [syncError, setSyncError] = useState(false);
  const [remainingMs, setRemainingMs] = useState(0);
  const [retryVersion, setRetryVersion] = useState(0);
  const controllerRef = useRef<AbortController | null>(null);
  const renewKeyRef = useRef(false);
  const reconciledAttemptRef = useRef<string | null>(null);
  const pendingAttemptId = attempt?.status === "PENDING" ? attempt.id : null;
  const pendingAttemptExpiresAt =
    attempt?.status === "PENDING" ? attempt.expiresAt : null;

  // BE xác nhận không còn thanh toán được: bỏ attempt, xóa khóa idempotency để không dính attempt cũ.
  const markNotPayable = useCallback(
    (resolvedInvoiceId?: string) => {
      setAttempt(null);
      setNotPayable(true);
      if (resolvedInvoiceId) clearPayOsIdempotencyKey(resolvedInvoiceId);
      if (appointmentMode && appointmentId)
        clearPayOsIdempotencyKeyForAppointment(appointmentId);
    },
    [appointmentMode, appointmentId],
  );

  const startPayment = useCallback(
    async (renewKey: boolean, signal: AbortSignal) => {
      const currentInvoice = invoiceId
        ? await getBillingInvoice(invoiceId, signal)
        : appointmentId
          ? await createAppointmentInvoice(appointmentId, signal)
          : null;
      if (!currentInvoice)
        throw new Error("Không tìm thấy hóa đơn cần thanh toán.");
      if (signal.aborted) return;
      setInvoice(currentInvoice);
      if (currentInvoice.status === "VOID") {
        markNotPayable(currentInvoice.id);
        return;
      }
      if (currentInvoice.outstandingBalance <= 0) {
        setAttempt(null);
        return;
      }
      const pendingItems = currentInvoice.items.filter(
        (item) => Boolean(item.id) && item.status === "PENDING",
      );
      const hasOpenPaymentItem = currentInvoice.items.some(
        (item) => item.status === "PAYMENT_PENDING",
      );
      if (!embedded && pendingItems.length > 1 && !hasOpenPaymentItem) {
        setSelectedItemIds(pendingItems.map((item) => item.id));
        setAttempt(null);
        return;
      }
      const key = payOsIdempotencyKey(currentInvoice.id, renewKey);
      let currentAttempt: PayOsPaymentAttempt;
      try {
        currentAttempt = await createPayOsAttempt(
          currentInvoice.id,
          key,
          signal,
        );
      } catch (cause) {
        if (!(cause instanceof InvoiceNotPayableError)) throw cause;
        // INVOICE_NOT_PAYABLE cũng gặp khi hóa đơn vừa được trả đủ: đọc lại để phân biệt với đã hủy.
        const fresh = await getBillingInvoice(currentInvoice.id, signal).catch(
          () => null,
        );
        if (signal.aborted) return;
        if (fresh) setInvoice(fresh);
        if (fresh && fresh.status !== "VOID" && fresh.outstandingBalance <= 0) {
          setAttempt(null);
          return;
        }
        markNotPayable(currentInvoice.id);
        return;
      }
      if (!signal.aborted) {
        setRemainingMs(msUntilExpiry(currentAttempt.expiresAt));
        setAttempt(currentAttempt);
      }
    },
    [appointmentId, embedded, invoiceId, markNotPayable],
  );

  const startSelectedPayment = async (renewKey = false) => {
    if (!invoice || selectedItemIds.length === 0 || creatingAttempt) return;
    setCreatingAttempt(true);
    setError(null);
    const sortedIds = [...selectedItemIds].sort();
    const key = payOsIdempotencyKey(
      `${invoice.id}:${sortedIds.join(",")}`,
      renewKey,
    );
    try {
      const currentAttempt = await createPayOsAttempt(
        invoice.id,
        key,
        undefined,
        sortedIds,
      );
      setRemainingMs(msUntilExpiry(currentAttempt.expiresAt));
      setAttempt(currentAttempt);
    } catch (cause) {
      if (cause instanceof InvoiceNotPayableError) {
        const fresh = await getBillingInvoice(invoice.id).catch(() => null);
        if (fresh) setInvoice(fresh);
        if (fresh && fresh.status !== "VOID" && fresh.outstandingBalance <= 0) {
          setAttempt(null);
          return;
        }
        markNotPayable(invoice.id);
        return;
      }
      setError(
        cause instanceof Error
          ? cause.message
          : "Không thể tạo yêu cầu thanh toán. Vui lòng thử lại.",
      );
    } finally {
      setCreatingAttempt(false);
    }
  };

  const load = useCallback(
    async (renewKey = false) => {
      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;
      setLoading(true);
      setError(null);
      setSyncError(false);
      try {
        await startPayment(renewKey, controller.signal);
      } catch (cause) {
        if (!controller.signal.aborted) {
          if (cause instanceof InvoiceNotPayableError) markNotPayable();
          else
            setError(
              cause instanceof Error
                ? cause.message
                : "Không thể tạo yêu cầu thanh toán. Vui lòng thử lại.",
            );
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    },
    [startPayment, markNotPayable],
  );

  useEffect(() => {
    void load(renewKeyRef.current);
    renewKeyRef.current = false;
    return () => controllerRef.current?.abort();
  }, [load, retryVersion]);

  useEffect(() => {
    if (!pendingAttemptId || !pendingAttemptExpiresAt) return;
    const updateRemaining = () =>
      setRemainingMs(
        Math.max(0, Date.parse(pendingAttemptExpiresAt) - Date.now()),
      );
    updateRemaining();
    const interval = window.setInterval(updateRemaining, 1_000);
    return () => window.clearInterval(interval);
  }, [pendingAttemptId, pendingAttemptExpiresAt]);

  useEffect(() => {
    if (!pendingAttemptId) return;
    let stopped = false;
    let timeout: number | undefined;
    const controller = new AbortController();

    const poll = async () => {
      try {
        const shouldReconcile =
          isExpired(pendingAttemptExpiresAt) &&
          reconciledAttemptRef.current !== pendingAttemptId;
        if (shouldReconcile) reconciledAttemptRef.current = pendingAttemptId;
        const latest = shouldReconcile
          ? await reconcilePayOsAttempt(pendingAttemptId, controller.signal)
          : await getPayOsAttempt(pendingAttemptId, controller.signal);
        if (stopped || controller.signal.aborted) return;
        setRemainingMs(msUntilExpiry(latest.expiresAt));
        setAttempt(latest);
        if (latest.status === "CONFIRMED") {
          const refreshedInvoice = await getBillingInvoice(
            latest.invoiceId,
            controller.signal,
          );
          if (stopped || controller.signal.aborted) return;
          setInvoice(refreshedInvoice);
        }
        setSyncError(false);
        if (!isTerminal(latest.status))
          timeout = window.setTimeout(poll, POLL_INTERVAL_MS);
      } catch {
        if (stopped || controller.signal.aborted) return;
        setSyncError(true);
        timeout = window.setTimeout(poll, POLL_INTERVAL_MS * 2);
      }
    };

    timeout = window.setTimeout(poll, POLL_INTERVAL_MS);
    return () => {
      stopped = true;
      controller.abort();
      if (timeout !== undefined) window.clearTimeout(timeout);
    };
  }, [pendingAttemptId, pendingAttemptExpiresAt]);

  const checkNow = async () => {
    if (!attempt) return;
    try {
      if (isExpired(attempt.expiresAt))
        reconciledAttemptRef.current = attempt.id;
      const latest = await reconcilePayOsAttempt(attempt.id);
      setRemainingMs(msUntilExpiry(latest.expiresAt));
      setAttempt(latest);
      if (latest.status === "CONFIRMED")
        setInvoice(await getBillingInvoice(latest.invoiceId));
      setSyncError(false);
    } catch {
      setSyncError(true);
    }
  };

  const retryPayment = () => {
    renewKeyRef.current = true;
    setAttempt(null);
    setRetryVersion((version) => version + 1);
  };
  const returnHref = appointmentId
    ? PATIENT_ROUTES.appointmentDetail(appointmentId)
    : PATIENT_ROUTES.payments;

  if (loading) {
    return (
      <div aria-busy="true" className="space-y-4">
        {embedded ? (
          <p className="sr-only" role="status">
            Đang tạo mã thanh toán
          </p>
        ) : (
          <PortalPageHeader title="Đang tạo mã thanh toán" />
        )}
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  // Đã trả đủ: hóa đơn hết dư nợ hoặc lần thanh toán vừa được xác nhận. Chỉ một card, một nút.
  const paid =
    (invoice !== null &&
      invoice.status !== "VOID" &&
      invoice.outstandingBalance <= 0) ||
    attempt?.status === "CONFIRMED";
  const expired =
    attempt !== null &&
    ["EXPIRED", "CANCELLED", "FAILED"].includes(attempt.status);
  // Hóa đơn đã hủy (lịch bị hủy): không còn tạo mã được.
  const invoiceVoid = !paid && notPayable;
  // "Tạo mã mới" khi mã cũ hết hạn và hóa đơn vẫn còn dư nợ.
  const canRenew = !notPayable;
  const selectableItems =
    invoice?.items.filter(
      (item) => Boolean(item.id) && item.status === "PENDING",
    ) ?? [];
  const showItemPicker =
    !embedded &&
    !paid &&
    !invoiceVoid &&
    attempt === null &&
    selectableItems.length > 1;
  const selectedTotal = selectableItems
    .filter((item) => selectedItemIds.includes(item.id))
    .reduce((sum, item) => sum + item.lineTotal, 0);
  return (
    <div className="space-y-5">
      {embedded ? (
        <p className="text-base text-muted-foreground">
          Quét mã QR để thanh toán phí khám trước khi check-in.
        </p>
      ) : (
        <PortalPageHeader title="Thanh toán hóa đơn" />
      )}

      {error ? (
        <div className="space-y-4 rounded-xl border bg-card p-5">
          <p className="text-base text-destructive" role="alert">
            {error}
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              className={publicButtonClass("secondary")}
              onClick={() => void load()}
              type="button"
            >
              Thử lại
            </button>
          </div>
        </div>
      ) : null}

      {paid ? (
        <PayOsPaidCard
          action={
            embedded ? (
              <button
                className={publicButtonClass("primary")}
                onClick={() => onFinish({ paid: true })}
                type="button"
              >
                Hoàn tất
              </button>
            ) : (
              <Link
                className={publicButtonClass("primary")}
                href={
                  !invoiceId && invoice
                    ? PATIENT_ROUTES.payInvoice(invoice.id)
                    : returnHref
                }
              >
                {!invoiceId && invoice ? "Xem hóa đơn" : "Về mục Thanh toán"}
              </Link>
            )
          }
          amount={invoice?.paidAmount || attempt?.amount || 0}
          invoiceNumber={invoice?.invoiceNumber ?? null}
        />
      ) : null}

      {invoiceVoid ? <PayOsInvoiceVoidNotice /> : null}

      {invoice ? <PayOsInvoiceCard invoice={invoice} /> : null}

      {showItemPicker ? (
        <section
          aria-label="Chọn dịch vụ cần thanh toán"
          className="space-y-4 rounded-xl border bg-card p-5"
        >
          <div className="space-y-1">
            <h3 className="text-lg font-semibold">
              Chọn dịch vụ cần thanh toán
            </h3>
            <p className="text-sm text-muted-foreground">
              Bạn có thể chọn một hoặc nhiều dịch vụ chưa thanh toán để tạo mã
              QR PayOS.
            </p>
          </div>
          <div className="space-y-2.5">
            {selectableItems.map((item) => {
              const checked = selectedItemIds.includes(item.id);
              return (
                <label
                  className="flex cursor-pointer items-start justify-between gap-3 rounded-lg border p-3"
                  key={item.id}
                >
                  <span className="flex items-start gap-3">
                    <Checkbox
                      checked={checked}
                      disabled={creatingAttempt}
                      onCheckedChange={(value) =>
                        setSelectedItemIds((ids) =>
                          value === true
                            ? [...new Set([...ids, item.id])]
                            : ids.filter((id) => id !== item.id),
                        )
                      }
                    />
                    <span className="min-w-0 break-words font-medium">
                      {item.description}
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">
                    {formatCurrencyVnd(item.lineTotal)}
                  </span>
                </label>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
            <p className="text-base">
              Số tiền thanh toán:{" "}
              <strong className="tabular-nums">
                {formatCurrencyVnd(selectedTotal)}
              </strong>
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                className={publicButtonClass("primary")}
                disabled={creatingAttempt || selectedItemIds.length === 0}
                onClick={() => void startSelectedPayment()}
                type="button"
              >
                {creatingAttempt
                  ? "Đang tạo mã thanh toán..."
                  : "Thanh toán với PayOS"}
              </button>
              <Link
                className={publicButtonClass("secondary")}
                href={returnHref}
              >
                {appointmentId ? "Quay lại lịch hẹn" : "Về mục Thanh toán"}
              </Link>
            </div>
          </div>
        </section>
      ) : null}

      {!paid && attempt?.status === "PENDING" ? (
        <>
          <div className="grid items-start gap-4 md:grid-cols-2">
            <PayOsQrCard
              attempt={attempt}
              remainingMs={remainingMs}
              syncError={syncError}
            />
            {remainingMs > 0 ? (
              <PayOsTransferDetails amount={attempt.amount} attempt={attempt} />
            ) : null}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:flex sm:flex-row-reverse sm:flex-wrap sm:items-center sm:justify-start">
            <button
              className={cn(
                publicButtonClass("primary"),
                "w-full sm:w-auto sm:min-w-48",
              )}
              onClick={() => void checkNow()}
              type="button"
            >
              <RefreshCw aria-hidden className="size-4 shrink-0" />
              Kiểm tra trạng thái
            </button>
            {embedded ? null : (
              <Link
                className={cn(
                  publicButtonClass("secondary"),
                  "w-full sm:w-auto",
                )}
                href={returnHref}
              >
                <ArrowLeft aria-hidden className="size-4 shrink-0" />
                {appointmentId ? "Quay lại lịch hẹn" : "Về mục Thanh toán"}
              </Link>
            )}
          </div>
        </>
      ) : null}

      {!paid && expired && canRenew ? (
        <section
          className="space-y-4 rounded-xl border bg-card p-5"
          role="status"
        >
          <div className="space-y-2">
            <h3 className="text-lg font-semibold">
              Mã thanh toán đã hết hiệu lực
            </h3>
            <p className="text-sm text-muted-foreground">
              Hệ thống đã kiểm tra trạng thái với PayOS. Hóa đơn vẫn còn dư nợ;
              bạn có thể tạo mã mới để thanh toán.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              className={publicButtonClass("primary")}
              disabled={loading}
              onClick={retryPayment}
              type="button"
            >
              Tạo mã thanh toán mới
            </button>
          </div>
        </section>
      ) : null}

      {!paid && !invoiceVoid ? (
        <p className="text-sm text-muted-foreground">
          {formatAppMessage("MSG-93")}
        </p>
      ) : null}

      {!paid && attempt?.status === "RECONCILIATION_REQUIRED" ? (
        <section
          className="space-y-3 rounded-xl border bg-card p-5"
          role="alert"
        >
          <h3 className="text-lg font-semibold">Cần kiểm tra giao dịch</h3>
          <p className="text-sm text-muted-foreground">
            Hệ thống chưa thể xác nhận trạng thái giao dịch. Vui lòng không tạo
            mã mới và liên hệ lễ tân để được hỗ trợ kiểm tra.
          </p>
        </section>
      ) : null}
    </div>
  );
}
