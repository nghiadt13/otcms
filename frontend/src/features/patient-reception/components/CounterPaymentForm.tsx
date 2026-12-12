"use client";

import { useEffect, useRef, useState } from "react";
import {
  cancelCounterQrAttempt,
  cancelOnlineAttemptForCounter,
  createCounterQrAttempt,
  createClinicalVisitCounterQrAttempt,
  getActiveInvoicePaymentAttempt,
  getBillingInvoice,
  recordCounterPayment,
  recordClinicalVisitCounterPayment,
  type BillingInvoice,
  type PayOsPaymentAttempt,
} from "@/lib/api/billingApi";
import { isApiError } from "@/lib/api/apiError";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { INVOICE_ITEM_STATUS_LABELS } from "@/lib/domain/billingLabels";
import { formatAppMessage, messageFromError } from "@/lib/messages/appMessages";
import { FormModal, InfoRow, money, SelectField } from "./ReceptionUi";
import { CounterQrPanel } from "./CounterQrPanel";

type Method = "CASH" | "COUNTER_QR";

/**
 * Thu tiền tại quầy trên một hóa đơn (phí khám hoặc đợt chỉ định). Lễ tân chọn các khoản PENDING
 * cần thu; số tiền do BE tính. Phương thức chỉ có tiền mặt hoặc QR PayOS tại quầy (B13).
 * `onPaid` nhận mã lần thanh toán khi BE xác nhận, để màn gọi mở biên lai.
 */
export function CounterPaymentForm({
  invoice,
  title,
  description,
  note,
  onClose,
  onPaid,
  clinicalVisitId,
  blockedReason,
  emptyMessage,
  initialQrAttempt,
  initialSelectedItemIds,
  renewQrIdempotencyKey,
  allowedMethods = ["CASH", "COUNTER_QR"],
}: {
  invoice: BillingInvoice;
  title: string;
  description: string;
  /** Ghi chú thêm dưới nút xác nhận (ví dụ quy định gửi kỹ thuật viên). */
  note?: string;
  onClose: () => void;
  onPaid: (paymentId: string) => Promise<void> | void;
  /** Set when one receipt collects item IDs from the clinical invoices of a visit. */
  clinicalVisitId?: string;
  /** Prevents a new batch while any included order already has an open/reconciliation payment. */
  blockedReason?: string | null;
  emptyMessage?: string;
  initialQrAttempt?: PayOsPaymentAttempt | null;
  initialSelectedItemIds?: readonly string[];
  /** A prior QR attempt is known to be closed, so its stored idempotency key must not be replayed. */
  renewQrIdempotencyKey?: boolean;
  /** Restricts available counter payment methods (e.g. ["CASH"] for doctor-routed cash clinical orders). */
  allowedMethods?: readonly Method[];
}) {
  const [lineItems, setLineItems] = useState(invoice.items);
  const payable = lineItems.filter((item) => item.status === "PENDING");
  const hasPaymentPending = lineItems.some(
    (item) => item.status === "PAYMENT_PENDING",
  );
  const [selected, setSelected] = useState<string[]>(() =>
    initialQrAttempt && initialSelectedItemIds?.length
      ? [...initialSelectedItemIds]
      : payable.map((item) => item.id),
  );
  const [localBlockedReason, setLocalBlockedReason] = useState(blockedReason);
  const [method, setMethod] = useState<Method>(allowedMethods[0] ?? "CASH");
  const [received, setReceived] = useState(false);
  const [pending, setPending] = useState(false);
  const [qrAttempt, setQrAttempt] = useState<PayOsPaymentAttempt | null>(
    initialQrAttempt ?? null,
  );
  const [onlineAttempt, setOnlineAttempt] =
    useState<PayOsPaymentAttempt | null>(null);
  const [checkingPending, setCheckingPending] = useState(false);
  const [pendingCheckTick, setPendingCheckTick] = useState(0);
  const [error, setError] = useState("");
  const key = useRef({ fingerprint: "", value: "" });
  const renewQrKeyOnOpen = useRef(Boolean(renewQrIdempotencyKey));
  const busy = useRef(false);
  const chosen = payable.filter((item) => selected.includes(item.id));
  const total = chosen.reduce((sum, item) => sum + item.lineTotal, 0);
  const valid = chosen.length > 0 && !localBlockedReason;

  useEffect(() => {
    if (
      payable.length > 0 ||
      !hasPaymentPending ||
      qrAttempt !== null ||
      localBlockedReason
    ) {
      return;
    }
    const controller = new AbortController();
    let active = true;
    void Promise.resolve()
      .then(async () => {
        if (active) setCheckingPending(true);
        const [latestInvoice, activeAttempt] = await Promise.all([
          getBillingInvoice(invoice.id, controller.signal).catch(() => null),
          getActiveInvoicePaymentAttempt(invoice.id, controller.signal).catch(
            () => null,
          ),
        ]);
        if (!active || controller.signal.aborted) return;
        if (latestInvoice) {
          setLineItems(latestInvoice.items);
          const nextPending = latestInvoice.items
            .filter((item) => item.status === "PENDING")
            .map((item) => item.id);
          if (nextPending.length > 0) {
            setSelected(nextPending);
            setOnlineAttempt(null);
            return;
          }
        }
        if (activeAttempt?.channel === "COUNTER_QR") {
          setSelected(
            (latestInvoice?.items ?? invoice.items)
              .filter((item) => item.status === "PAYMENT_PENDING")
              .map((item) => item.id),
          );
          setQrAttempt(activeAttempt);
          setOnlineAttempt(null);
        } else {
          setOnlineAttempt(activeAttempt);
        }
      })
      .finally(() => {
        if (active) setCheckingPending(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
    // Không đưa lineItems vào đây: effect tự setLineItems bằng mảng mới sau mỗi lần tải, nên sẽ chạy
    // lại không dừng và gọi API dồn dập tới khi bị giới hạn 429. Chỉ chạy lại khi trạng thái tổng đổi
    // hoặc người dùng bấm "Làm mới trạng thái".
  }, [
    hasPaymentPending,
    invoice.id,
    invoice.items,
    localBlockedReason,
    payable.length,
    pendingCheckTick,
    qrAttempt,
  ]);

  function idempotencyKey(fingerprint: string, renew = false): string {
    // Giữ một khóa cho cùng một lần thu (kể cả khi thử lại sau lỗi mạng hoặc mở lại form).
    if (!renew && key.current.fingerprint === fingerprint)
      return key.current.value;
    let value = crypto.randomUUID();
    try {
      const slot = `otcms:counter-payment:${fingerprint}`;
      value = renew ? value : (sessionStorage.getItem(slot) ?? value);
      sessionStorage.setItem(slot, value);
    } catch {
      /* Khóa trong bộ nhớ vẫn ổn định khi không có sessionStorage. */
    }
    key.current = { fingerprint, value };
    return value;
  }

  async function pay() {
    if (!valid || qrAttempt || busy.current) return;
    busy.current = true;
    setPending(true);
    setError("");
    const fingerprint = `${clinicalVisitId ?? invoice.id}:${[...selected].sort().join(",")}:${method}`;
    try {
      const paymentKey = idempotencyKey(
        fingerprint,
        method === "COUNTER_QR" && renewQrKeyOnOpen.current,
      );
      if (method === "COUNTER_QR") renewQrKeyOnOpen.current = false;
      if (method === "CASH") {
        const attempt = clinicalVisitId
          ? await recordClinicalVisitCounterPayment(
              clinicalVisitId,
              selected,
              paymentKey,
            )
          : await recordCounterPayment(invoice.id, selected, paymentKey);
        await onPaid(attempt.id);
      } else {
        setQrAttempt(
          clinicalVisitId
            ? await createClinicalVisitCounterQrAttempt(
                clinicalVisitId,
                selected,
                paymentKey,
              )
            : await createCounterQrAttempt(invoice.id, selected, paymentKey),
        );
      }
    } catch (cause) {
      if (
        method === "COUNTER_QR" &&
        isApiError(cause) &&
        cause.errorCode === "GATEWAY_UNAVAILABLE"
      ) {
        setError(
          "Hiện không tạo được mã QR PayOS. Vui lòng thử lại sau hoặc chọn Tiền mặt tại quầy.",
        );
        return;
      }
      // Lỗi có mã MSG thì hiện đúng mã. Lỗi mạng: không biết giao dịch đã ghi hay chưa → MSG-52.
      setError(
        isApiError(cause)
          ? messageFromError(cause)
          : formatAppMessage("MSG-52"),
      );
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  async function returnToPaymentMethods() {
    if (!qrAttempt || busy.current) return;
    busy.current = true;
    setPending(true);
    setError("");
    try {
      const latest =
        qrAttempt.status === "PENDING"
          ? await cancelCounterQrAttempt(qrAttempt.id)
          : qrAttempt;
      if (latest.status === "CONFIRMED") {
        await onPaid(latest.id);
        return;
      }
      if (!["FAILED", "CANCELLED", "EXPIRED"].includes(latest.status)) {
        setError(
          "Chưa xác nhận được mã QR đã đóng. Vui lòng kiểm tra trạng thái trước khi đổi cách thu.",
        );
        return;
      }
      setLineItems((current) =>
        current.map((item) =>
          selected.includes(item.id) && item.status === "PAYMENT_PENDING"
            ? { ...item, status: "PENDING" }
            : item,
        ),
      );
      setMethod("CASH");
      setReceived(false);
      setLocalBlockedReason(null);
      renewQrKeyOnOpen.current = true;
      setQrAttempt(null);
    } catch (cause) {
      setError(messageFromError(cause));
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  // Bệnh nhân đang đứng ở quầy nhưng link PayOS trực tuyến của họ còn giữ khoản phí: hủy link (BE hỏi PayOS
  // trước). Nếu PayOS báo đã trả thì coi như đã thu; nếu đã đóng thì trả khoản về Chưa thanh toán để thu tại quầy.
  async function releaseOnlineAttempt() {
    if (!onlineAttempt || busy.current) return;
    busy.current = true;
    setPending(true);
    setError("");
    try {
      const latest = await cancelOnlineAttemptForCounter(onlineAttempt.id);
      if (latest.status === "CONFIRMED") {
        await onPaid(latest.id);
        return;
      }
      if (!["FAILED", "CANCELLED", "EXPIRED"].includes(latest.status)) {
        setError(
          "Chưa xác nhận được giao dịch trực tuyến đã đóng. Vui lòng thử lại sau ít phút.",
        );
        return;
      }
      const released = lineItems
        .filter((item) => item.status === "PAYMENT_PENDING")
        .map((item) => item.id);
      setLineItems((current) =>
        current.map((item) =>
          released.includes(item.id) ? { ...item, status: "PENDING" } : item,
        ),
      );
      setSelected(released);
      setOnlineAttempt(null);
      setMethod(allowedMethods[0] ?? "CASH");
      setReceived(false);
    } catch (cause) {
      setError(messageFromError(cause));
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  function prepareNewCounterQr() {
    const retryable = lineItems.filter(
      (item) => item.status === "PENDING" || item.status === "PAYMENT_PENDING",
    );
    const retryIds = retryable.map((item) => item.id);
    const fingerprint = `${clinicalVisitId ?? invoice.id}:${[...retryIds].sort().join(",")}:COUNTER_QR`;
    idempotencyKey(fingerprint, true);
    renewQrKeyOnOpen.current = false;
    setSelected(retryIds);
    setLineItems((current) =>
      current.map((item) =>
        retryIds.includes(item.id) ? { ...item, status: "PENDING" } : item,
      ),
    );
    setMethod("COUNTER_QR");
    setReceived(false);
    setLocalBlockedReason(null);
    setQrAttempt(null);
    setError("");
  }

  return (
    <FormModal
      title={title}
      description={description}
      onClose={onClose}
      busy={pending}
      wide
    >
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void pay();
        }}
      >
        <p>Hóa đơn {invoice.invoiceNumber}</p>
        <div className="space-y-2">
          {lineItems.map((item) => (
            <label className="flex items-start gap-3" key={item.id}>
              <Checkbox
                checked={selected.includes(item.id)}
                disabled={
                  pending ||
                  item.status !== "PENDING" ||
                  qrAttempt !== null ||
                  Boolean(clinicalVisitId)
                }
                onCheckedChange={(value) =>
                  setSelected((ids) =>
                    value === true
                      ? [...new Set([...ids, item.id])]
                      : ids.filter((id) => id !== item.id),
                  )
                }
              />
              <span className="min-w-0 flex-1">
                <span className="block break-words">{item.description}</span>
                <span className="block text-sm text-muted-foreground">
                  {money(item.lineTotal)} ·{" "}
                  {INVOICE_ITEM_STATUS_LABELS[item.status]}
                </span>
              </span>
            </label>
          ))}
        </div>
        <dl>
          <InfoRow label="Đã thu">{money(invoice.paidAmount)}</InfoRow>
          <InfoRow label="Còn phải thu">
            {money(invoice.outstandingBalance)}
          </InfoRow>
        </dl>
        {localBlockedReason ? (
          <p role="status" className="text-sm text-muted-foreground">
            {localBlockedReason}
          </p>
        ) : null}
        {payable.length > 0 && qrAttempt === null && !localBlockedReason ? (
          <>
            {allowedMethods.length > 1 ? (
              <SelectField
                label="Phương thức thanh toán"
                value={method}
                onChange={(value) => {
                  setMethod(value as Method);
                  setReceived(false);
                }}
                disabled={pending}
                options={allowedMethods.map((m) =>
                  m === "CASH"
                    ? { value: "CASH", label: "Tiền mặt tại quầy" }
                    : { value: "COUNTER_QR", label: "Mã QR PayOS tại quầy" },
                )}
              />
            ) : (
              <p className="text-sm text-muted-foreground">
                Phương thức thanh toán:{" "}
                <strong className="text-foreground">
                  {method === "CASH"
                    ? "Tiền mặt tại quầy"
                    : "Mã QR PayOS tại quầy"}
                </strong>
              </p>
            )}
            <p>
              Số tiền thu: <strong>{money(total)}</strong>
            </p>
            {method === "CASH" ? (
              <label className="flex items-start gap-3">
                <Checkbox
                  checked={received}
                  onCheckedChange={(value) => setReceived(value === true)}
                  disabled={pending || !valid}
                />
                <span>
                  Đã nhận tiền và kiểm tra đúng số tiền, bệnh nhân và các khoản.
                </span>
              </label>
            ) : null}
            {note && <p className="text-sm text-muted-foreground">{note}</p>}
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button
              type="submit"
              disabled={pending || !valid || (method === "CASH" && !received)}
            >
              {pending
                ? "Đang ghi nhận..."
                : method === "CASH"
                  ? "Xác nhận thu tiền"
                  : "Tạo mã QR"}
            </Button>
          </>
        ) : null}
        {qrAttempt ? (
          <CounterQrPanel
            attempt={qrAttempt}
            onAttemptChange={setQrAttempt}
            onConfirmed={(paymentId) => void onPaid(paymentId)}
          />
        ) : null}
        {qrAttempt &&
        ["PENDING", "FAILED", "CANCELLED", "EXPIRED"].includes(
          qrAttempt.status,
        ) ? (
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => void returnToPaymentMethods()}
          >
            {pending
              ? "Đang kiểm tra mã QR..."
              : "Quay lại phương thức thanh toán"}
          </Button>
        ) : null}
        {qrAttempt && error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        {qrAttempt &&
        ["FAILED", "CANCELLED", "EXPIRED"].includes(qrAttempt.status) ? (
          <Button type="button" variant="outline" onClick={prepareNewCounterQr}>
            Tạo mã QR mới
          </Button>
        ) : null}
        {payable.length === 0 &&
        hasPaymentPending &&
        !qrAttempt &&
        !localBlockedReason ? (
          <div className="space-y-3 rounded-md border bg-muted/50 p-3 text-sm">
            {checkingPending ? (
              <p role="status" className="text-muted-foreground">
                Đang kiểm tra giao dịch thanh toán đang chờ...
              </p>
            ) : (
              <>
                <p role="status">
                  {onlineAttempt?.channel === "ONLINE"
                    ? "Khoản này đang có giao dịch thanh toán trực tuyến qua PayOS chờ xác nhận."
                    : "Khoản này đang ở trạng thái chờ xác nhận thanh toán nên chưa thể tích chọn thu tiền mặt."}
                </p>
                {onlineAttempt?.channel === "ONLINE" ? (
                  <p className="text-muted-foreground">
                    Nếu bệnh nhân muốn trả tại quầy, hãy hủy giao dịch trực
                    tuyến. Hệ thống kiểm tra với PayOS trước: nếu bệnh nhân đã
                    trả thì ghi nhận đã thu, không hủy.
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={checkingPending || pending}
                    onClick={() => setPendingCheckTick((value) => value + 1)}
                  >
                    Làm mới trạng thái
                  </Button>
                  {onlineAttempt?.channel === "ONLINE" ? (
                    <Button
                      type="button"
                      size="sm"
                      disabled={pending}
                      onClick={() => void releaseOnlineAttempt()}
                    >
                      {pending
                        ? "Đang hủy giao dịch..."
                        : "Hủy giao dịch trực tuyến để thu tại quầy"}
                    </Button>
                  ) : null}
                </div>
              </>
            )}
          </div>
        ) : null}
        {payable.length === 0 && !hasPaymentPending && !localBlockedReason ? (
          <p role="status">{emptyMessage ?? "Đã thanh toán"}</p>
        ) : null}
      </form>
    </FormModal>
  );
}
