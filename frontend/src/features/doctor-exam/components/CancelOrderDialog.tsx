"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { getDoctorExamApi } from "../api/doctorExamApi";
import { useAsyncAction } from "../hooks/useAsyncAction";
import type { CancelCause, ParaclinicalOrder } from "../types/doctorExam";

// Cancelling an order without results requires a reason.

const CAUSES: Record<CancelCause, string> = {
  PATIENT_DECLINED: "Bệnh nhân từ chối",
  CLINIC_UNABLE:
    "Phòng khám không thực hiện được (chống chỉ định, thay chỉ định...)",
};

export function CancelOrderDialog({
  order,
  onClose,
  onCancelled,
}: {
  order: ParaclinicalOrder | null;
  onClose: () => void;
  onCancelled: () => void;
}) {
  const [cause, setCause] = useState<CancelCause>("CLINIC_UNABLE");
  const [reason, setReason] = useState("");
  const { pending, run } = useAsyncAction();
  const empty = !reason.trim();
  const unpaid = order?.status === "PENDING_PAYMENT";

  // Đóng dialog thì đặt lại nguyên nhân và lý do, để chỉ định sau không mang giá trị của lần trước.
  function close() {
    setCause("CLINIC_UNABLE");
    setReason("");
    onClose();
  }

  async function confirm() {
    if (!order || empty) return;
    const done = await run(async () => {
      await getDoctorExamApi().cancelOrder(order, cause, reason.trim());
      return true;
    }, "MSG-46");
    if (!done) return;
    onCancelled();
    close();
  }

  return (
    <Dialog open={order !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Hủy chỉ định</DialogTitle>
          <DialogDescription>
            {unpaid
              ? `${order?.serviceName}. Chỉ định chưa thanh toán sẽ được hủy và có thể tạo lại.`
              : `${order?.serviceName}. Vui lòng chọn nguyên nhân và nhập lý do hủy.`}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {!unpaid ? (
            <div className="space-y-1.5">
              <Label htmlFor="cancel-cause">Nguyên nhân</Label>
              <NativeSelect
                id="cancel-cause"
                className="w-full"
                value={cause}
                onChange={(e) => setCause(e.target.value as CancelCause)}
              >
                {(Object.keys(CAUSES) as CancelCause[]).map((item) => (
                  <NativeSelectOption key={item} value={item}>
                    {CAUSES[item]}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
          ) : null}
          <div className="space-y-1.5">
            <Label htmlFor="cancel-reason">Lý do hủy</Label>
            <Textarea
              id="cancel-reason"
              rows={3}
              maxLength={500}
              aria-required="true"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={close}>
            Giữ chỉ định
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={pending || empty}
            onClick={() => void confirm()}
          >
            {pending ? "Đang hủy..." : "Hủy chỉ định"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
