import type { CursorPageResponse } from "@/lib/api/pagination";
import type { ActorRole, StaffRole } from "@/lib/domain/clinicRoles";

/**
 * Nhóm nghiệp vụ của hành động (bộ lọc "Loại hành động" và biểu tượng ở bảng).
 * BE có thể thêm nhóm mới: dạng `string` để mã lạ vẫn hiển thị được.
 */
export type ActivityCategory =
  | "ACCOUNT"
  | "STAFF_PROFILE"
  | "STAFF_SHIFT"
  | "SCHEDULING"
  | "APPOINTMENT"
  | "VISIT"
  | "LABORATORY"
  | "DIAGNOSTIC"
  | "CLINICAL"
  | "BILLING"
  | "ROOM"
  | "SERVICE"
  | "CONTENT"
  | "ANNOUNCEMENT"
  | "REVIEW"
  | "PAYMENT"
  | "RESULT_CORRECTION";

/** Không có khóa before/after/payload: nhật ký không bao giờ trả nội dung thay đổi. */
export type ActivityLogItem = {
  id: string;
  /** ISO có offset, ví dụ "2026-10-20T09:15:00+07:00". */
  occurredAt: string;
  actorUsername: string;
  actorRole: ActorRole;
  category: string;
  /** Mã hành động do module ghi, có thể kèm hậu tố ":ALLOWED". Bảng nhãn: labels/activityLabels.ts. */
  action: string;
  /** Vai trò được tạo/đổi (CREATE_ACCOUNT, CHANGE_ACCOUNT_ROLE). */
  actionRole: StaffRole | null;
  /** Trạng thái mới, chỉ có khi đổi trạng thái lịch hẹn. */
  statusAfter: string | null;
  recordType: string;
  /** Tên dễ nhận biết (bệnh nhân, nhân viên, dịch vụ...) do BE tra từ mã bản ghi. */
  recordLabel: string | null;
  /** Lý do người thao tác nhập: sửa kết quả, hủy/đổi lịch, hoàn tiền, báo nghỉ... */
  reason: string | null;
  allowedActions: "view"[];
};

export type ActivityLogDetail = ActivityLogItem & {
  recordCode: string | null;
  systemNote: string | null;
};

export type ActivityLogFilters = {
  /** YYYY-MM-DD */
  from: string;
  to: string;
  /** Giá trị là nhóm; null = tất cả. */
  action: ActivityCategory | null;
  record: string;
  actor: string;
};

export type ActivityLogPage = CursorPageResponse<ActivityLogItem>;
