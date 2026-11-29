// Trạng thái hiệu lực của lịch hẹn: lịch Đã đặt chưa trả phí mà giờ hẹn đã tới được coi là đã hủy
// (cùng quy tắc với màn tiếp nhận của lễ tân). Lịch đã trả giữ nguyên trạng thái để nhân viên xử lý.

/** Trạng thái hiệu lực của một lịch hẹn theo trạng thái BE; `now` là epoch ms (mặc định: lúc gọi). */
export function effectiveAppointmentStatus(
  status: string,
  startTime: string,
  examFeePaid: boolean | null,
  now = Date.now(),
): string {
  if (
    status === "CONFIRMED" &&
    examFeePaid !== true &&
    Date.parse(startTime) <= now
  ) {
    return "CANCELLED";
  }
  return status;
}
