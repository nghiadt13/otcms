"use client";

import { useMemo, useState } from "react";
import { Check, Copy } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { confirmRefund, type RefundItem } from "@/lib/api/refundsApi";
import { formatCurrencyVnd } from "@/lib/format/formatCurrencyVnd";
import { notifyError, notifySuccess } from "@/lib/messages/notify";
import {
  buildVietQrPayload,
  sanitizeTransferPurpose,
} from "@/lib/payments/vietQrPayload";

/** Nội dung chuyển khoản hoàn tiền, để bệnh nhân đối chiếu trong sao kê. */
export const refundTransferPurpose = (invoiceNumber: string): string =>
  sanitizeTransferPurpose(`HOAN TIEN ${invoiceNumber}`);

/** Payload VietQR của khoản; thiếu/sai thông tin tài khoản thì null (không vẽ QR). */
function payloadOf(item: RefundItem): string | null {
  if (!item.bankBin || !item.bankAccountNumber) return null;
  try {
    return buildVietQrPayload({
      bankBin: item.bankBin,
      accountNumber: item.bankAccountNumber,
      amount: item.amount,
      purpose: refundTransferPurpose(item.invoiceNumber),
    });
  } catch {
    return null;
  }
}

/**
 * Hoàn tiền bằng chuyển khoản: QR VietQR tạo tại chỗ (quét bằng app ngân hàng của phòng khám) kèm
 * thông tin để chép tay; chuyển xong bấm "Đã chuyển khoản" để ghi nhận (MSG-96). Bệnh nhân sau đó
 * xác nhận đã nhận hoặc chưa nhận được tiền.
 */
export function RefundBankTransferDialog({
  item,
  onClose,
  onConfirmed,
}: {
  item: RefundItem;
  onClose: () => void;
  onConfirmed: () => void;
}) {
  const [pending, setPending] = useState(false);
  const payload = useMemo(() => payloadOf(item), [item]);
  const purpose = refundTransferPurpose(item.invoiceNumber);

  async function confirm() {
    setPending(true);
    try {
      await confirmRefund(item.itemId);
      notifySuccess("MSG-96", {
        amount: formatCurrencyVnd(item.amount),
        patientName: item.patientName,
      });
      onConfirmed();
    } catch (error) {
      notifyError(error);
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Chuyển khoản hoàn tiền</DialogTitle>
          <DialogDescription>
            Quét mã bằng ứng dụng ngân hàng của phòng khám hoặc chép thông tin
            bên dưới. Chỉ bấm &quot;Đã chuyển khoản&quot; sau khi giao dịch
            thành công.
          </DialogDescription>
        </DialogHeader>
        {payload ? (
          <div className="flex justify-center">
            <div className="rounded-xl border border-border bg-card p-3">
              <QRCodeSVG
                value={payload}
                size={200}
                role="img"
                aria-label="Mã VietQR chuyển khoản hoàn tiền"
                data-payload={payload}
              />
            </div>
          </div>
        ) : (
          <Alert variant="destructive">
            <AlertDescription>
              Thiếu hoặc sai thông tin tài khoản nhận tiền nên không tạo được mã
              QR. Vui lòng kiểm tra lại với bệnh nhân.
            </AlertDescription>
          </Alert>
        )}
        <dl className="divide-y divide-border rounded-xl border border-border px-4">
          <InfoRow label="Bệnh nhân" value={item.patientName} />
          <InfoRow label="Dịch vụ" value={item.description} />
          <InfoRow
            label="Số tiền"
            value={formatCurrencyVnd(item.amount)}
            copyValue={String(item.amount)}
          />
          <InfoRow label="Ngân hàng" value={item.bankShortName ?? "—"} />
          <InfoRow
            label="Số tài khoản"
            value={item.bankAccountNumber ?? "—"}
            copyValue={item.bankAccountNumber ?? undefined}
          />
          <InfoRow
            label="Chủ tài khoản"
            value={item.bankAccountName ?? "—"}
            copyValue={item.bankAccountName ?? undefined}
          />
          <InfoRow label="Nội dung" value={purpose} copyValue={purpose} />
        </dl>
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={onClose}>
            Hủy
          </Button>
          <Button disabled={pending} onClick={() => void confirm()}>
            {pending ? "Đang xác nhận..." : "Đã chuyển khoản"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function InfoRow({
  label,
  value,
  copyValue,
}: {
  label: string;
  value: string;
  copyValue?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <div className="min-w-0">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className="text-sm font-medium break-words tabular-nums">
          {value}
        </dd>
      </div>
      {copyValue ? <CopyButton label={label} value={copyValue} /> : null}
    </div>
  );
}

function CopyButton({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      aria-label={`Sao chép ${label.toLowerCase()}`}
      onClick={() => {
        void navigator.clipboard.writeText(value).then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1_500);
        });
      }}
    >
      {copied ? (
        <Check aria-hidden className="size-3.5" />
      ) : (
        <Copy aria-hidden className="size-3.5" />
      )}
      {copied ? "Đã chép" : "Sao chép"}
    </Button>
  );
}
