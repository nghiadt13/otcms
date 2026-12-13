"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { ImageUp } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { OtpInput } from "@/components/ui/otp-input";
import { isApiError } from "@/lib/api/apiError";
import { messageFromError } from "@/lib/messages/appMessages";
import { parseVietQrPayload } from "@/lib/payments/vietQrPayload";
import {
  listRefundBanks,
  requestRefundOtp,
  requestUnavailabilityRefund,
  type RefundBank,
} from "../../api/patientAppointmentLiveApi";
import {
  ACCOUNT_NAME_MAX_LENGTH,
  maskAccountNumber,
  normalizeAccountName,
  normalizeAccountNumber,
  validateBankAccount,
  type BankAccountErrors,
  type BankAccountFields,
} from "../../schema/patientRefundForm";

/** Thời gian chờ trước khi được gửi lại mã (giây). */
export const OTP_RESEND_COOLDOWN_SECONDS = 60;

const OTP_INVALID_TEXT =
  "Mã xác minh không đúng hoặc đã hết hạn. Vui lòng kiểm tra lại hoặc gửi lại mã.";

function otpRequestErrorText(error: unknown): string {
  const code = isApiError(error) ? error.errorCode : undefined;
  if (code === "RATE_LIMIT_EXCEEDED")
    return "Bạn đã yêu cầu mã quá nhiều lần. Vui lòng thử lại sau ít phút.";
  if (code === "EMAIL_DELIVERY_UNAVAILABLE")
    return "Chưa gửi được email chứa mã xác minh. Vui lòng thử lại sau hoặc chọn nhận tại phòng khám.";
  return messageFromError(error);
}

/**
 * Nhận hoàn tiền bằng chuyển khoản: ngân hàng, số tài khoản, tên chủ tài khoản → "Xác minh" gửi mã
 * 6 số tới email tài khoản → nhập mã → "Gửi". Sửa thông tin ngân hàng sau khi đã gửi mã thì phải
 * xác minh lại, để mã luôn gắn với đúng tài khoản người dùng đã thấy.
 */
export function PatientBankRefundForm({
  appointmentId,
  onBack,
  onBusyChange,
  onSubmitted,
}: {
  appointmentId: string;
  onBack: () => void;
  onBusyChange: (busy: boolean) => void;
  onSubmitted: (notice: string) => void;
}) {
  const [banks, setBanks] = useState<RefundBank[] | null>(null);
  const [banksError, setBanksError] = useState("");
  const [banksToken, setBanksToken] = useState(0);
  const [fields, setFields] = useState<BankAccountFields>({
    bankBin: "",
    accountNumber: "",
    accountName: "",
  });
  const [errors, setErrors] = useState<BankAccountErrors>({});
  const [maskedEmail, setMaskedEmail] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState("");
  const [formError, setFormError] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState<"otp" | "submit" | null>(null);
  const [qrReading, setQrReading] = useState(false);
  const [qrStatus, setQrStatus] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);
  const qrInputRef = useRef<HTMLInputElement>(null);
  const accountNameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    listRefundBanks(controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) setBanks(items);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setBanksError(messageFromError(error));
      });
    return () => controller.abort();
  }, [banksToken]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((s) => s - 1), 1_000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  function setBusyState(next: "otp" | "submit" | null) {
    setBusy(next);
    onBusyChange(next !== null);
  }

  function update(field: keyof BankAccountFields, value: string) {
    setFields((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setFormError("");
    setQrStatus(null);
    // Mã đã gửi gắn với thông tin cũ: sửa thông tin thì phải xác minh lại.
    if (maskedEmail) {
      setMaskedEmail(null);
      setCode("");
      setCodeError("");
    }
  }

  async function handleQrFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setQrReading(true);
    setQrStatus(null);
    setFormError("");
    const objectUrl = URL.createObjectURL(file);
    try {
      const { BrowserQRCodeReader } = await import("@zxing/browser");
      const result = await new BrowserQRCodeReader().decodeFromImageUrl(
        objectUrl,
      );
      const parsed = parseVietQrPayload(result.getText());
      if (!parsed) {
        setQrStatus({
          tone: "error",
          text: "Ảnh này không chứa mã VietQR ngân hàng hợp lệ. Vui lòng chọn ảnh khác hoặc nhập thủ công.",
        });
        return;
      }
      const accountNumber = normalizeAccountNumber(parsed.accountNumber);
      const parsedName = parsed.accountName
        ? normalizeAccountName(parsed.accountName)
        : "";
      const bankSupported =
        banks === null || banks.some((bank) => bank.bin === parsed.bankBin);

      setFields((current) => {
        const nextAccountName = parsedName || current.accountName;
        return {
          bankBin: bankSupported ? parsed.bankBin : current.bankBin,
          accountNumber,
          accountName: nextAccountName,
        };
      });
      setErrors((current) => ({
        ...current,
        ...(bankSupported ? { bankBin: undefined } : {}),
        ...(accountNumber ? { accountNumber: undefined } : {}),
        ...(parsedName ? { accountName: undefined } : {}),
      }));
      if (maskedEmail) {
        setMaskedEmail(null);
        setCode("");
        setCodeError("");
      }

      if (!bankSupported) {
        setQrStatus({
          tone: "error",
          text: "Đã đọc số tài khoản từ QR, nhưng ngân hàng trong mã chưa được hỗ trợ. Vui lòng chọn ngân hàng thủ công.",
        });
        return;
      }

      const hasName = Boolean(parsedName || fields.accountName.trim());
      setQrStatus({
        tone: "success",
        text: hasName
          ? "Đã điền thông tin từ ảnh QR. Vui lòng kiểm tra lại và bấm Xác minh."
          : "Đã điền ngân hàng và số tài khoản từ ảnh QR. Vui lòng nhập Tên chủ tài khoản và bấm Xác minh.",
      });
      if (!hasName) {
        window.setTimeout(() => accountNameRef.current?.focus(), 0);
      }
    } catch {
      setQrStatus({
        tone: "error",
        text: "Không đọc được mã QR từ ảnh này. Vui lòng chọn ảnh rõ nét hơn hoặc nhập thủ công.",
      });
    } finally {
      URL.revokeObjectURL(objectUrl);
      setQrReading(false);
    }
  }

  async function sendOtp() {
    const found = validateBankAccount(fields);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setBusyState("otp");
    setFormError("");
    setCodeError("");
    try {
      const result = await requestRefundOtp(appointmentId);
      setMaskedEmail(result.maskedEmail);
      setCode("");
      setCooldown(OTP_RESEND_COOLDOWN_SECONDS);
    } catch (error) {
      setFormError(otpRequestErrorText(error));
    } finally {
      setBusyState(null);
    }
  }

  async function submit() {
    if (!/^\d{6}$/.test(code)) {
      setCodeError("Nhập mã gồm 6 chữ số.");
      return;
    }
    setBusyState("submit");
    setFormError("");
    setCodeError("");
    const accountName = fields.accountName.trim();
    try {
      await requestUnavailabilityRefund(appointmentId, {
        method: "BANK_TRANSFER",
        bankBin: fields.bankBin,
        accountNumber: fields.accountNumber,
        accountName,
        otpCode: code,
      });
      const bank = banks?.find((b) => b.bin === fields.bankBin);
      const account = [bank?.shortName, maskAccountNumber(fields.accountNumber)]
        .filter(Boolean)
        .join(" ");
      onSubmitted(
        `Đã gửi yêu cầu hoàn tiền qua chuyển khoản tới tài khoản ${account} (${accountName}). Phòng khám sẽ báo cho bạn khi đã chuyển tiền.`,
      );
    } catch (error) {
      if (isApiError(error) && error.errorCode === "REFUND_OTP_INVALID")
        setCodeError(OTP_INVALID_TEXT);
      else setFormError(messageFromError(error));
    } finally {
      setBusyState(null);
    }
  }

  const disabled = busy !== null || qrReading;
  const bankLocked = Boolean(maskedEmail);

  function unlockBankFields() {
    setMaskedEmail(null);
    setCode("");
    setCodeError("");
    setFormError("");
  }

  return (
    <div className="space-y-4 py-2">
      <div className="space-y-1.5">
        <input
          ref={qrInputRef}
          type="file"
          accept="image/*"
          aria-label="Chọn ảnh QR từ thư viện"
          className="sr-only"
          disabled={disabled || bankLocked}
          onChange={(event) => void handleQrFileChange(event)}
        />
        <Button
          type="button"
          variant="outline"
          className="w-full"
          disabled={disabled || bankLocked}
          onClick={() => qrInputRef.current?.click()}
        >
          <ImageUp aria-hidden className="size-4" />
          {qrReading ? "Đang đọc mã QR..." : "Chọn ảnh QR từ thư viện"}
        </Button>
        {qrStatus ? (
          <p
            role={qrStatus.tone === "error" ? "alert" : "status"}
            className={
              qrStatus.tone === "error"
                ? "text-xs text-destructive"
                : "text-xs text-primary"
            }
          >
            {qrStatus.text}
          </p>
        ) : null}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="refund-bank">Ngân hàng</Label>
        {banksError ? (
          <div className="flex flex-wrap items-center gap-2">
            <p role="alert" className="text-sm text-destructive">
              {banksError}
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setBanksError("");
                setBanksToken((t) => t + 1);
              }}
            >
              Thử lại
            </Button>
          </div>
        ) : (
          <NativeSelect
            id="refund-bank"
            className="w-full"
            disabled={disabled || bankLocked || banks === null}
            aria-invalid={Boolean(errors.bankBin)}
            value={fields.bankBin}
            onChange={(event) => update("bankBin", event.target.value)}
          >
            <NativeSelectOption value="">
              {banks === null
                ? "Đang tải danh sách ngân hàng..."
                : "Chọn ngân hàng"}
            </NativeSelectOption>
            {(banks ?? []).map((bank) => (
              <NativeSelectOption key={bank.bin} value={bank.bin}>
                {bank.shortName} – {bank.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
        <FieldError text={errors.bankBin} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="refund-account-number">Số tài khoản</Label>
        <Input
          id="refund-account-number"
          inputMode="numeric"
          autoComplete="off"
          disabled={disabled || bankLocked}
          aria-invalid={Boolean(errors.accountNumber)}
          value={fields.accountNumber}
          onChange={(event) =>
            update("accountNumber", normalizeAccountNumber(event.target.value))
          }
        />
        <FieldError text={errors.accountNumber} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="refund-account-name">Tên chủ tài khoản</Label>
        <Input
          ref={accountNameRef}
          id="refund-account-name"
          autoComplete="off"
          maxLength={ACCOUNT_NAME_MAX_LENGTH}
          disabled={disabled || bankLocked}
          aria-invalid={Boolean(errors.accountName)}
          value={fields.accountName}
          onChange={(event) =>
            update("accountName", normalizeAccountName(event.target.value))
          }
        />
        <p className="text-xs text-muted-foreground">
          Viết hoa, không dấu, đúng như tên in trên tài khoản ngân hàng.
        </p>
        <FieldError text={errors.accountName} />
      </div>
      {maskedEmail ? (
        <div className="space-y-2">
          <Alert>
            <AlertDescription>
              Mã xác minh đã gửi tới {maskedEmail}. Mã có hiệu lực trong thời
              gian ngắn.
            </AlertDescription>
          </Alert>
          <Label htmlFor="refund-otp">Mã xác minh</Label>
          <OtpInput
            id="refund-otp"
            value={code}
            disabled={disabled}
            invalid={Boolean(codeError)}
            describedBy={codeError ? "refund-otp-error" : undefined}
            onChange={(next) => {
              setCode(next);
              setCodeError("");
            }}
          />
          {codeError ? (
            <p
              id="refund-otp-error"
              role="alert"
              className="text-sm text-destructive"
            >
              {codeError}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-4">
            <Button
              type="button"
              variant="link"
              className="h-auto px-0"
              disabled={disabled || cooldown > 0}
              onClick={() => void sendOtp()}
            >
              {cooldown > 0 ? `Gửi lại mã (${cooldown}s)` : "Gửi lại mã"}
            </Button>
            <Button
              type="button"
              variant="link"
              className="h-auto px-0 text-muted-foreground"
              disabled={disabled}
              onClick={unlockBankFields}
            >
              Sửa thông tin tài khoản
            </Button>
          </div>
        </div>
      ) : null}
      {formError ? (
        <p role="alert" className="text-sm text-destructive">
          {formError}
        </p>
      ) : null}
      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          onClick={onBack}
        >
          Quay lại
        </Button>
        {maskedEmail ? (
          <Button
            type="button"
            disabled={disabled}
            onClick={() => void submit()}
          >
            {busy === "submit" ? "Đang gửi..." : "Gửi"}
          </Button>
        ) : (
          <Button
            type="button"
            disabled={disabled || banks === null}
            onClick={() => void sendOtp()}
          >
            {busy === "otp" ? "Đang gửi mã..." : "Xác minh"}
          </Button>
        )}
      </DialogFooter>
    </div>
  );
}

function FieldError({ text }: { text?: string }) {
  return text ? (
    <p role="alert" className="text-sm text-destructive">
      {text}
    </p>
  ) : null;
}
