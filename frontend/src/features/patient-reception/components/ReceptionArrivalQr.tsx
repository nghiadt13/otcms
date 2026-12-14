"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Button } from "@/components/ui/button";
import { isApiError } from "@/lib/api/apiError";
import { getCurrentClinicArrivalProof } from "../api/receptionLiveApi";
import { messageFromError } from "@/lib/messages/appMessages";
import { FormModal } from "./ReceptionUi";

/**
 * 1 mã QR thống nhất tại quầy:
 * - Khách chưa đăng nhập quét bằng camera điện thoại -> mở `/walk-in?proof=...` để lấy số thứ tự gặp lễ tân.
 * - Bệnh nhân đã đặt lịch đăng nhập, mở lịch hẹn và quét cùng mã này -> tự tách `proof` và check-in vào phòng bác sĩ.
 */
export function ReceptionArrivalQr({ onClose }: { onClose: () => void }) {
  const [proof, setProof] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let timer: number | undefined;
    const refresh = async () => {
      try {
        const result = await getCurrentClinicArrivalProof();
        if (!active) return;
        setProof(result.proof);
        setExpiresAt(result.expiresAt);
        setError("");
        timer = window.setTimeout(
          () => void refresh(),
          Math.max(5, result.refreshAfterSeconds) * 1000,
        );
      } catch (cause) {
        if (!active) return;
        setError(
          isApiError(cause) && cause.status === 503
            ? "Backend chưa nạp APP_ARRIVAL_QR_HMAC_SECRET. Hãy khởi động lại backend sau khi cấu hình backend/.env."
            : messageFromError(cause),
        );
        timer = window.setTimeout(() => void refresh(), 5000);
      }
    };
    void refresh();
    return () => {
      active = false;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, []);

  const basePath = process.env.NEXT_BASE_PATH || "";
  const qrValue =
    proof && typeof window !== "undefined"
      ? `${window.location.origin}${basePath}/walk-in?proof=${encodeURIComponent(proof)}`
      : proof;

  return (
    <FormModal
      title="Check-in / Lấy số thứ tự"
      description="Một mã QR dùng chung cho cả hai luồng. Mã tự làm mới định kỳ."
      onClose={onClose}
    >
      <div className="flex flex-col items-center gap-4">
        <ul className="w-full space-y-1 rounded-lg border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          <li>
            •{" "}
            <strong className="text-foreground">
              Chưa đăng nhập (Walk-in):
            </strong>{" "}
            quét bằng camera điện thoại để điền thông tin và lấy số gặp lễ tân.
          </li>
          <li>
            • <strong className="text-foreground">Đã đặt lịch:</strong> đăng
            nhập, mở lịch hẹn và quét mã này để vào hàng đợi phòng bác sĩ.
          </li>
        </ul>
        {qrValue ? (
          <div className="rounded-xl bg-white p-4">
            <QRCodeSVG value={qrValue} size={240} level="M" />
          </div>
        ) : (
          <p role={error ? "alert" : "status"} className="text-sm">
            {error || "Đang tạo mã QR…"}
          </p>
        )}
        {expiresAt && (
          <p className="text-xs text-muted-foreground">
            Mã hiện tại hết hạn lúc{" "}
            {new Date(expiresAt).toLocaleTimeString("vi-VN", {
              timeZone: "Asia/Ho_Chi_Minh",
            })}
          </p>
        )}
        {error && proof && (
          <p role="alert" className="text-sm text-destructive">
            {error}. Hệ thống sẽ thử tạo mã mới.
          </p>
        )}
        <Button variant="outline" onClick={onClose}>
          Đóng
        </Button>
      </div>
    </FormModal>
  );
}
