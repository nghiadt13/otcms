import type { BookingSelection } from "./bookingSelection";

// Năm bước của wizard đặt lịch khu bệnh nhân (bước "payment" chỉ mở sau khi lịch đã được tạo). Bước chỉ là cách chia màn hình: giá trị lựa chọn vẫn
// nằm ở `BookingSelection`, bước hiện tại là state riêng của BookingFlow.

export const WIZARD_STEPS = [
  { key: "account", label: "Tài khoản" },
  { key: "patient", label: "Người khám" },
  { key: "schedule", label: "Dịch vụ và lịch" },
  { key: "review", label: "Xác nhận" },
  { key: "payment", label: "Thanh toán" },
] as const;

export type WizardStepKey = (typeof WIZARD_STEPS)[number]["key"];

export const wizardStepIndex = (step: WizardStepKey): number =>
  WIZARD_STEPS.findIndex((item) => item.key === step);

/** Bước đã đủ thông tin để sang bước sau. Bước tài khoản chỉ xác nhận, không chặn. */
export function canLeaveWizardStep(
  step: WizardStepKey,
  selection: BookingSelection,
): boolean {
  switch (step) {
    case "account":
      return true;
    case "patient":
      return selection.patientId !== null;
    case "schedule":
      return (
        selection.serviceId !== null &&
        selection.doctor !== null &&
        selection.date !== null &&
        selection.startAt !== null
      );
    case "review":
    case "payment":
      return false;
  }
}

/** Câu nói còn thiếu gì khi nút "Tiếp tục" đang khóa; null khi đã đủ. */
export function wizardMissingHint(
  step: WizardStepKey,
  selection: BookingSelection,
): string | null {
  if (canLeaveWizardStep(step, selection)) return null;
  if (step === "patient") return "Chọn người đi khám để tiếp tục.";
  if (step === "schedule") {
    if (!selection.serviceId) return "Chọn loại khám để xem bác sĩ.";
    if (!selection.doctor) return "Chọn bác sĩ để tiếp tục.";
    if (!selection.date) return "Chọn ngày khám để xem giờ còn trống.";
    return "Chọn giờ khám để tiếp tục.";
  }
  return null;
}
