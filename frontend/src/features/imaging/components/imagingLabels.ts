import type { StatusTone } from "@/components/admin/StatusBadge";

export const IMAGING_STATUS_LABELS: Record<string, string> = {
  PENDING: "Đã chỉ định",
  IN_PROGRESS: "Đang thực hiện",
  RESULT_AVAILABLE: "Đã có kết quả",
  REVIEWED: "Bác sĩ đã xem",
  CANCELLED: "Đã hủy",
};

export const IMAGING_STATUS_TONES: Record<string, StatusTone> = {
  PENDING: "warning",
  IN_PROGRESS: "info",
  RESULT_AVAILABLE: "success",
  REVIEWED: "success",
  CANCELLED: "danger",
};

export function formatImagingStatusLabel(status: string): string {
  return IMAGING_STATUS_LABELS[status] ?? status;
}

export function imagingStatusTone(status: string): StatusTone {
  return IMAGING_STATUS_TONES[status] ?? "neutral";
}

export function formatImagingTypeLabel(imagingType: string): string {
  const normalized = imagingType.trim().toUpperCase();
  if (
    normalized === "MR" ||
    normalized === "MRI" ||
    normalized.includes("MRI")
  ) {
    return "MRI";
  }
  if (
    normalized === "CT" ||
    normalized === "CT_SCAN" ||
    normalized.includes("CT")
  ) {
    return "CT";
  }
  if (
    normalized === "US" ||
    normalized === "ULTRASOUND" ||
    normalized.includes("ULTRASOUND")
  ) {
    return "Siêu âm";
  }
  if (
    normalized === "XR" ||
    normalized === "DR" ||
    normalized === "CR" ||
    normalized === "DX" ||
    normalized === "XRAY" ||
    normalized === "X_RAY" ||
    normalized === "X-RAY" ||
    normalized.includes("XRAY") ||
    normalized.includes("X_RAY") ||
    normalized.includes("X-RAY")
  ) {
    return "X-quang";
  }
  if (normalized === "ENDOSCOPY") {
    return "Nội soi";
  }
  if (normalized === "MAMMOGRAPHY" || normalized === "MG") {
    return "Chụp nhũ ảnh";
  }
  return imagingType;
}
