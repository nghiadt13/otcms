// Thông báo cá nhân của người đang đăng nhập (UC63), tài nguyên /api/v1/me/notifications.
// Khác "Thông báo phòng khám" (feature announcements). Hình dữ liệu = JSON contract.

export type NotificationAction = "markRead";

/**
 * Loại bản ghi liên quan. Admin chỉ nhận APPOINTMENT; khu bệnh nhân nhận cả bốn loại.
 * Loại → đường dẫn màn do lớp ghép (app/) quyết, feature không biết route của khu khác.
 */
export type NotificationRecordKind =
  | "APPOINTMENT"
  | "VISIT"
  | "VISIT_RESULT"
  | "PAYMENT"
  | "REVIEW"
  | "SHIFT_REQUEST"
  | "REFUND_REQUEST";

export interface NotificationRelatedRecord {
  kind: NotificationRecordKind;
  id: string;
  /** false: bản ghi đã mất hoặc ngoài quyền, ẩn nút "Mở" và báo không còn. */
  available: boolean;
}

export interface NotificationItem {
  id: string;
  type?: string;
  title: string;
  /** Nội dung đầy đủ, hiện trong Sheet chi tiết. */
  content: string;
  /** ISO có offset, ví dụ "2026-10-20T08:45:00+07:00". */
  createdAt: string;
  read: boolean;
  relatedRecord: NotificationRelatedRecord | null;
  /** ["markRead"] khi chưa đọc, [] khi đã đọc. */
  allowedActions: NotificationAction[];
}

export interface NotificationListFilters {
  /** undefined = tất cả; true = chỉ chưa đọc. */
  unread?: boolean;
}

export interface UnreadNotificationCount {
  unreadCount: number;
}
