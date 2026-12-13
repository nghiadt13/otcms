import type { LucideIcon } from "lucide-react";
import {
  Activity,
  CalendarCheck,
  CalendarClock,
  CalendarOff,
  ClipboardList,
  DoorOpen,
  FilePen,
  FileText,
  FlaskConical,
  IdCard,
  Megaphone,
  ScanLine,
  Star,
  Stethoscope,
  UserCog,
  Wallet,
} from "lucide-react";
import { ROLE_LABELS, type StaffRole } from "@/lib/domain/clinicRoles";
import type { ActivityCategory } from "../types/activityLog";

type CategoryInfo = { label: string; icon: LucideIcon };

const CATEGORIES: Record<ActivityCategory, CategoryInfo> = {
  ACCOUNT: { label: "Tài khoản", icon: UserCog },
  STAFF_PROFILE: { label: "Hồ sơ nhân viên", icon: IdCard },
  STAFF_SHIFT: { label: "Ca làm việc", icon: CalendarClock },
  SCHEDULING: { label: "Báo nghỉ", icon: CalendarOff },
  APPOINTMENT: { label: "Lịch hẹn", icon: CalendarCheck },
  VISIT: { label: "Lượt khám", icon: ClipboardList },
  LABORATORY: { label: "Xét nghiệm", icon: FlaskConical },
  DIAGNOSTIC: { label: "Chẩn đoán hình ảnh", icon: ScanLine },
  CLINICAL: { label: "Sửa kết quả", icon: FilePen },
  BILLING: { label: "Thanh toán & hoàn tiền", icon: Wallet },
  ROOM: { label: "Phòng", icon: DoorOpen },
  SERVICE: { label: "Dịch vụ", icon: Stethoscope },
  CONTENT: { label: "Nội dung website", icon: FileText },
  ANNOUNCEMENT: { label: "Thông báo", icon: Megaphone },
  REVIEW: { label: "Đánh giá", icon: Star },
  PAYMENT: { label: "Thanh toán", icon: Wallet },
  RESULT_CORRECTION: { label: "Sửa kết quả", icon: FilePen },
};

/** Thứ tự trong bộ lọc "Loại hành động"; bỏ nhóm cũ trùng nghĩa (PAYMENT, RESULT_CORRECTION). */
export const CATEGORY_FILTER_OPTIONS: ActivityCategory[] = [
  "ACCOUNT",
  "STAFF_PROFILE",
  "STAFF_SHIFT",
  "SCHEDULING",
  "APPOINTMENT",
  "VISIT",
  "LABORATORY",
  "DIAGNOSTIC",
  "CLINICAL",
  "BILLING",
  "ROOM",
  "SERVICE",
  "CONTENT",
  "ANNOUNCEMENT",
  "REVIEW",
];

export function activityCategory(category: string): CategoryInfo {
  return (
    (CATEGORIES as Record<string, CategoryInfo | undefined>)[category] ?? {
      label: "Khác",
      icon: Activity,
    }
  );
}

const RECORD_TYPE_LABELS: Record<string, string> = {
  ACCOUNT: "Tài khoản",
  PATIENT: "Bệnh nhân",
  APPOINTMENT: "Lịch hẹn",
  VISIT: "Lượt khám",
  VISIT_ASSIGNMENT: "Lượt khám",
  QUEUE_ENTRY: "Hàng chờ",
  SERVICE_ORDER: "Chỉ định",
  DIAGNOSTIC_REQUEST: "Chỉ định chẩn đoán hình ảnh",
  ADMIN_REQUEST: "Yêu cầu báo nghỉ",
  WORK_SHIFT: "Ca làm việc",
  SHIFT_TEMPLATE: "Mẫu ca",
  DOCTOR_PROFILE: "Hồ sơ bác sĩ",
  STAFF_PROFILE: "Hồ sơ nhân viên",
  STAFF_SHIFT: "Ca làm việc",
  ROOM: "Phòng",
  ROOM_RESERVATION: "Giữ phòng",
  SERVICE: "Dịch vụ",
  CONTENT: "Nội dung",
  ANNOUNCEMENT: "Thông báo",
  REVIEW: "Đánh giá",
  PATIENT_REVIEW: "Đánh giá",
  INVOICE_ITEM: "Khoản thu",
  PAYMENT: "Thanh toán",
  PAYMENT_ATTEMPT: "Thanh toán",
  CLINICAL_RESULT: "Kết quả cận lâm sàng",
  IMAGING_STUDY: "Ca chụp",
};

export function formatRecordType(recordType: string): string {
  return RECORD_TYPE_LABELS[recordType] ?? "Bản ghi";
}

/** `{role}` được thay bằng nhãn vai trò, bỏ nếu không có. Khóa là mã đã bỏ hậu tố ":…". */
const ACTION_LABELS: Record<string, string> = {
  // Tài khoản
  CREATE: "Tạo tài khoản {role}",
  CREATE_ACCOUNT: "Tạo tài khoản {role}",
  ACTIVATE: "Mở lại tài khoản",
  REACTIVATE_ACCOUNT: "Mở lại tài khoản",
  DEACTIVATE: "Vô hiệu hóa tài khoản",
  DEACTIVATE_ACCOUNT: "Vô hiệu hóa tài khoản",
  CHANGE_ACCOUNT_ROLE: "Đổi vai trò thành {role}",
  CHANGE_ACCOUNT_EMAIL: "Đổi email tài khoản",
  REISSUE_PASSWORD: "Cấp lại mật khẩu",
  // Nhân viên, ca làm việc, báo nghỉ
  CREATE_STAFF_PROFILE: "Tạo hồ sơ nhân viên",
  UPDATE_STAFF_PROFILE: "Sửa hồ sơ nhân viên",
  CREATE_STAFF_SHIFT: "Tạo ca làm việc",
  UPDATE_STAFF_SHIFT: "Sửa ca làm việc",
  CANCEL_STAFF_SHIFT: "Hủy ca làm việc",
  CANCEL_STAFF_SHIFT_SLOT: "Hủy khung giờ trong ca",
  PUBLISH_DOCTOR_SHIFT: "Công bố ca bác sĩ",
  REASSIGN_STAFF_SHIFT_SLOT: "Chuyển khung giờ sang bác sĩ khác",
  LOCK_APPOINTMENT_SLOT: "Khóa khung giờ hẹn",
  UNLOCK_APPOINTMENT_SLOT: "Mở khóa khung giờ hẹn",
  UPDATE_SHIFT_TEMPLATE: "Sửa mẫu ca",
  SHIFT_UNAVAILABILITY_REQUESTED: "Gửi yêu cầu báo nghỉ",
  SHIFT_UNAVAILABILITY_APPROVED: "Duyệt yêu cầu báo nghỉ",
  SHIFT_UNAVAILABILITY_REJECTED: "Từ chối yêu cầu báo nghỉ",
  SHIFT_UNAVAILABILITY_WITHDRAWN: "Rút yêu cầu báo nghỉ",
  // Lịch hẹn
  CREATED: "Đặt lịch hẹn",
  CANCELLED: "Hủy lịch hẹn",
  RESCHEDULED: "Đổi giờ hẹn",
  DOCTOR_REASSIGNED: "Đổi bác sĩ phụ trách",
  STATUS_CHANGED: "Đổi trạng thái lịch hẹn",
  // Lượt khám, hàng chờ
  WALK_IN_CREATED: "Tiếp nhận bệnh nhân vãng lai",
  WALK_IN_CANCELLED: "Hủy tiếp nhận vãng lai",
  WALK_IN_CLOSED: "Đóng lượt khám vãng lai",
  VISIT_CLOSED: "Đóng lượt khám",
  VISIT_LEFT: "Bệnh nhân rời phòng khám",
  VISIT_RETURNED: "Bệnh nhân quay lại khám",
  VISIT_INCOMPLETE: "Lượt khám chưa hoàn tất",
  VISIT_AWAITING_CONCLUSION: "Chờ bác sĩ kết luận",
  ATTENDING_DOCTOR_TRANSFERRED: "Chuyển bác sĩ phụ trách lượt khám",
  SERVICE_ORDER_ROOM_TRANSFERRED: "Chuyển phòng thực hiện chỉ định",
  STARTED: "Bắt đầu bước khám",
  COMPLETED: "Hoàn tất bước khám",
  ASSIGNED: "Phân công bác sĩ",
  UNASSIGNED: "Bỏ phân công bác sĩ",
  QUEUE_ABSENT: "Đánh dấu vắng khi gọi số",
  QUEUE_REPOSITION: "Đổi thứ tự hàng chờ",
  RESERVED: "Giữ phòng",
  RELEASED: "Trả phòng",
  EXTENDED: "Gia hạn giữ phòng",
  // Xét nghiệm
  ASSIGN_ROOM: "Phân phòng xét nghiệm",
  COLLECTED: "Lấy mẫu xét nghiệm",
  SENT: "Gửi mẫu cho đối tác",
  RECEIVED: "Nhận kết quả từ đối tác",
  ATTACH_PARTNER_REPORT: "Đính kèm kết quả đối tác",
  SAVE_RESULT_DRAFT: "Lưu nháp kết quả xét nghiệm",
  RELEASE_RESULT: "Trả kết quả xét nghiệm",
  CORRECT_RESULT: "Sửa kết quả xét nghiệm",
  // Chẩn đoán hình ảnh
  CREATE_REQUEST: "Tạo chỉ định chẩn đoán hình ảnh",
  ACQUISITION_STARTED: "Bắt đầu chụp",
  RECORD_FIRST_USE: "Ghi nhận bắt đầu chụp",
  RECORD_SUBSEQUENT_USE_EVIDENCE: "Ghi nhận lần chụp tiếp theo",
  LATE_FIRST_USE_RECONCILIATION: "Đối soát lần chụp ghi nhận muộn",
  DOCTOR_CANCELLED_BEFORE_FIRST_USE: "Bác sĩ hủy chỉ định trước khi chụp",
  SERVICE_NOT_PERFORMED: "Ghi nhận không thực hiện chỉ định",
  LINK_CONFIRMED_STUDY: "Liên kết ca chụp",
  UPLOAD_CLINIC_REPORT: "Tải lên phiếu kết quả",
  SAVE_FINDINGS: "Lưu kết luận hình ảnh",
  SAVE_FINDINGS_DRAFT: "Lưu nháp kết luận hình ảnh",
  COMPLETE_FINDINGS: "Hoàn tất kết luận hình ảnh",
  FINDINGS_RELEASE: "Phát hành kết luận hình ảnh",
  CREATE_FINDINGS_CORRECTION: "Sửa kết luận đã phát hành",
  REVIEW_RESULT: "Xem kết quả hình ảnh",
  VIEW_HISTORY: "Xem lịch sử khám",
  // Sửa kết quả
  RESULT_AMENDED: "Sửa kết quả đã duyệt",
  CORRECT_APPROVED_RESULT: "Sửa kết quả đã duyệt",
  // Thanh toán, hoàn tiền
  RECORD_PAYMENT: "Ghi nhận thanh toán",
  REFUND_REQUESTED: "Yêu cầu hoàn tiền",
  REFUND_CONFIRMED: "Xác nhận hoàn tiền",
  REFUND_REJECTED: "Từ chối hoàn tiền",
  REFUND_HANDED_OVER: "Bàn giao tiền hoàn",
  REFUND_RECEIPT_CONFIRMED: "Bệnh nhân xác nhận đã nhận tiền hoàn",
  REFUND_RECEIPT_DISPUTED: "Bệnh nhân báo chưa nhận tiền hoàn",
  REFUND_DISPUTE_RESOLVED: "Xử lý báo chưa nhận tiền hoàn",
  // Phòng, dịch vụ
  CREATE_ROOM: "Tạo phòng",
  UPDATE_ROOM: "Sửa phòng",
  CHANGE_ROOM_STATUS: "Đổi trạng thái phòng",
  CREATE_SERVICE: "Tạo dịch vụ",
  UPDATE_SERVICE: "Sửa dịch vụ",
  CHANGE_SERVICE_STATUS: "Đổi trạng thái dịch vụ",
  // Nội dung, thông báo, đánh giá
  UPDATE_CONTENT: "Sửa nội dung website",
  DELETE_CONTENT: "Xóa bài viết",
  UNPUBLISH_CONTENT: "Ngừng hiển thị bài viết",
  CREATE_ANNOUNCEMENT: "Tạo thông báo",
  UPDATE_ANNOUNCEMENT: "Sửa thông báo",
  HIDE: "Ẩn đánh giá",
  HIDE_REVIEW: "Ẩn đánh giá",
  UNHIDE: "Hiện lại đánh giá",
  SHOW_REVIEW: "Hiện lại đánh giá",
  REPLY: "Trả lời đánh giá",
  EDIT_REPLY: "Sửa câu trả lời đánh giá",
};

/** Đổi trạng thái lịch hẹn: gọi đúng tên việc đã làm thay cho "Đổi trạng thái". */
const APPOINTMENT_STATUS_ACTIONS: Record<string, string> = {
  CONFIRMED: "Xác nhận lịch hẹn",
  CHECKED_IN: "Tiếp nhận bệnh nhân (check-in)",
  IN_PROGRESS: "Bắt đầu khám",
  COMPLETED: "Hoàn tất lịch hẹn",
  NO_SHOW: "Đánh dấu không đến",
  CANCELLED: "Hủy lịch hẹn",
  AWAITING_PAYMENT: "Chuyển sang chờ thanh toán",
  PAYMENT_EXPIRED: "Hết hạn thanh toán",
};

type ActionInput = {
  action: string;
  actionRole: StaffRole | null;
  statusAfter: string | null;
  category: string;
};

/** Mã lạ (BE thêm mới) hiện "Thao tác khác · <nhóm>", không bao giờ lộ mã. */
export function formatActivityAction({
  action,
  actionRole,
  statusAfter,
  category,
}: ActionInput): string {
  const code = action.split(":")[0];
  if (code === "STATUS_CHANGED" && statusAfter) {
    const label = APPOINTMENT_STATUS_ACTIONS[statusAfter];
    if (label) return label;
  }
  const template = ACTION_LABELS[code];
  if (!template) return `Thao tác khác · ${activityCategory(category).label}`;
  return template
    .replace("{role}", actionRole ? ROLE_LABELS[actionRole] : "")
    .trim();
}

/** Một số lý do được lưu dưới dạng mã hệ thống. */
const REASON_CODES: Record<string, string> = {
  DOCTOR_UNAVAILABLE: "Bác sĩ vắng mặt",
  LEFT_RECEPTION: "Bệnh nhân rời quầy tiếp nhận",
  NO_SHOW: "Bệnh nhân không đến",
  PATIENT_LEFT: "Bệnh nhân tự rời đi",
};

export function formatActivityReason(reason: string | null): string | null {
  if (!reason) return null;
  const trimmed = reason.trim();
  if (!trimmed) return null;
  return REASON_CODES[trimmed] ?? trimmed;
}

export function formatActorRole(role: string): string {
  return (ROLE_LABELS as Record<string, string | undefined>)[role] ?? "";
}
