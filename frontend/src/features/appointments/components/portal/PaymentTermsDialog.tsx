"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { publicButtonClass } from "@/components/brand/publicButtonStyles";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PATIENT_ROUTES } from "@/lib/routes/patientRoutes";
import { cn } from "@/lib/utils";

// Điều khoản thanh toán phí khám trực tuyến: người dùng phải đánh dấu đồng ý trước khi sang trang
// thanh toán. Nội dung theo luật hiện có (BR-22, MSG-93): tự hủy khi còn ít nhất 2 giờ, phí khám đã
// trả không hoàn khi bệnh nhân tự hủy; chỉ hoàn khi phòng khám hủy hoặc bác sĩ không thể khám.
const PAYMENT_TERMS = [
  {
    title: "Hủy lịch & Hoàn phí",
    body: "Bạn có thể tự hủy lịch hẹn khi còn ít nhất 2 giờ trước giờ khám. Nếu đã thanh toán, bạn được chọn nhận hoàn phí tại phòng khám hoặc chuyển khoản ngân hàng. Sau mốc 2 giờ trước giờ khám, vui lòng liên hệ phòng khám.",
  },
  {
    title: "Đổi lịch hẹn",
    body: "Bạn có thể tự đổi lịch (cả chưa thanh toán và đã thanh toán) tối đa 2 lần khi còn ít nhất 2 giờ trước giờ khám, giới hạn trong cùng tuần lịch (Thứ 2–Chủ nhật). Nếu cuối tuần không còn ca trống, vui lòng hủy lịch và đặt lịch mới cho tuần sau.",
  },
  {
    title: "Giới hạn đặt lịch",
    body: "Mỗi hồ sơ bệnh nhân được đặt tối đa 2 lịch hẹn trong 1 ngày (1 ca sáng trước 12:00 và 1 ca chiều từ 12:00).",
  },
  {
    title: "Thanh toán",
    body: "Bạn sẽ được chuyển sang cổng thanh toán payOS. Lịch hẹn được ghi nhận đã thanh toán sau khi giao dịch thành công.",
  },
];

function NavigateAgreeButton({
  appointmentId,
  disabled,
}: {
  appointmentId: string;
  disabled: boolean;
}) {
  const router = useRouter();
  return (
    <button
      className={cn(publicButtonClass("primary"), "w-full sm:w-auto")}
      disabled={disabled}
      onClick={() => router.push(PATIENT_ROUTES.payAppointment(appointmentId))}
      type="button"
    >
      Đồng ý và thanh toán
    </button>
  );
}

export function PaymentTermsDialog({
  appointmentId,
  open,
  onOpenChange,
  onAgree,
}: {
  appointmentId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAgree?: () => void;
}) {
  const checkboxId = useId();
  const [agreed, setAgreed] = useState(false);

  function handleOpenChange(next: boolean) {
    // Mỗi lần mở lại phải đồng ý lại, không giữ lựa chọn cũ.
    if (!next) setAgreed(false);
    onOpenChange(next);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {/* Giới hạn chiều cao theo màn hình (dvh để tính cả thanh địa chỉ trên điện thoại): tiêu đề và
          nút luôn hiện, chỉ phần điều khoản cuộn. */}
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-3 sm:max-w-lg sm:gap-4">
        <DialogHeader className="shrink-0 pr-8">
          <DialogTitle className="text-lg sm:text-xl">
            Điều khoản thanh toán
          </DialogTitle>
          <DialogDescription className="text-sm sm:text-base">
            Vui lòng đọc kỹ các điều khoản sau trước khi thanh toán phí khám
            trực tuyến.
          </DialogDescription>
        </DialogHeader>
        <div className="-mx-4 min-h-0 flex-1 overflow-y-auto overscroll-contain px-4">
          <ul className="list-disc space-y-2 pl-5 text-[15px] leading-6 text-foreground/90 sm:text-base sm:leading-7">
            {PAYMENT_TERMS.map((term) => (
              <li key={term.title}>
                <span className="font-semibold text-foreground">
                  {term.title}:
                </span>{" "}
                {term.body}
              </li>
            ))}
          </ul>
        </div>
        <label
          className="flex shrink-0 cursor-pointer items-start gap-3 rounded-lg py-1 text-[15px] leading-6 text-foreground sm:text-base sm:leading-7"
          htmlFor={checkboxId}
        >
          <Checkbox
            checked={agreed}
            className="mt-0.5 size-5 shrink-0 border-muted-foreground sm:mt-1 [&_svg]:size-4"
            id={checkboxId}
            onCheckedChange={(next) => setAgreed(next === true)}
          />
          <span>Tôi đã đọc và đồng ý với các điều khoản thanh toán trên.</span>
        </label>
        <DialogFooter className="shrink-0 gap-3">
          <button
            className={cn(publicButtonClass("secondary"), "w-full sm:w-auto")}
            onClick={() => handleOpenChange(false)}
            type="button"
          >
            Để sau
          </button>
          {onAgree ? (
            <button
              className={cn(publicButtonClass("primary"), "w-full sm:w-auto")}
              disabled={!agreed}
              onClick={() => {
                handleOpenChange(false);
                onAgree();
              }}
              type="button"
            >
              Đồng ý và thanh toán
            </button>
          ) : (
            <NavigateAgreeButton
              appointmentId={appointmentId}
              disabled={!agreed}
            />
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
