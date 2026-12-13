import {
  Bell,
  CalendarClock,
  CalendarDays,
  ClipboardList,
  CreditCard,
  DoorOpen,
  FileCheck2,
  HandCoins,
  History,
  LayoutDashboard,
  ListOrdered,
  ReceiptText,
  Search,
  UserRound,
  UsersRound,
  Workflow,
} from "lucide-react";

export const receptionNavigation = [
  {
    section: "",
    title: "Tiếp nhận bệnh nhân",
    description: "Tiếp nhận, thu phí và check-in bệnh nhân.",
    icon: LayoutDashboard,
    group: "Tiếp nhận",
  },
  {
    section: "patients",
    title: "Hồ sơ bệnh nhân",
    description: "Tra cứu và cập nhật hồ sơ bệnh nhân.",
    icon: UsersRound,
    group: "Tiếp nhận",
  },
  {
    section: "care-links",
    title: "Xác minh người thân",
    description: "Xác nhận liên kết hồ sơ người thân.",
    icon: FileCheck2,
    group: "Tiếp nhận",
  },
  {
    section: "appointments",
    title: "Lịch hẹn",
    description: "Quản lý lịch hẹn và đặt lịch cho bệnh nhân.",
    icon: CalendarDays,
    group: "Tiếp nhận",
  },
  {
    section: "queues",
    title: "Hàng đợi phòng",
    description: "Điều phối hàng đợi tại các phòng.",
    icon: ListOrdered,
    group: "Điều phối",
  },
  {
    section: "visits",
    title: "Tiến trình lượt khám",
    description: "Theo dõi tiến trình lượt khám.",
    icon: Workflow,
    group: "Điều phối",
  },
  {
    section: "orders",
    title: "Chỉ định cận lâm sàng",
    description: "Thu phí và điều phối chỉ định cận lâm sàng.",
    icon: ClipboardList,
    group: "Điều phối",
  },
  {
    section: "payments",
    title: "Thu phí tại quầy",
    description: "Thu phí khám và dịch vụ tại quầy.",
    icon: CreditCard,
    group: "Thanh toán",
  },
  {
    section: "payment-history",
    title: "Lịch sử thanh toán",
    description: "Tra cứu giao dịch và in biên lai.",
    icon: History,
    group: "Thanh toán",
  },
  {
    section: "refunds",
    title: "Chờ hoàn tiền",
    description: "Xác nhận hoàn tiền mặt tại quầy.",
    icon: HandCoins,
    group: "Thanh toán",
  },
  {
    section: "rooms",
    title: "Phòng và tình trạng",
    description: "Tình trạng hoạt động các phòng.",
    icon: DoorOpen,
    group: "Tra cứu",
  },
  {
    section: "services",
    title: "Danh mục dịch vụ",
    description: "Tra cứu dịch vụ và bảng giá.",
    icon: Search,
    group: "Tra cứu",
  },
  {
    section: "shift-requests",
    title: "Báo nghỉ / báo bận",
    description: "Gửi và theo dõi yêu cầu nghỉ/bận.",
    icon: CalendarClock,
    group: "Cá nhân",
  },
  {
    section: "notifications",
    title: "Thông báo",
    description: "Thông báo công việc tại quầy.",
    icon: Bell,
    group: "Cá nhân",
  },
  {
    section: "account",
    title: "Tài khoản của tôi",
    description: "Thông tin tài khoản và mật khẩu.",
    icon: UserRound,
    group: "Cá nhân",
  },
] as const;
export type ReceptionSection = (typeof receptionNavigation)[number]["section"];
export const receptionHref = (section = "") =>
  `/reception${section ? `/${section}` : ""}`;
export const ReceiptIcon = ReceiptText;

/** Các màn lễ tân hiển thị dữ liệu từ API thật. */
const LIVE_RECEPTION_SECTIONS: ReadonlySet<ReceptionSection> =
  new Set<ReceptionSection>([
    "",
    "patients",
    "care-links",
    "appointments",
    "queues",
    "visits",
    "orders",
    "payments",
    "payment-history",
    "refunds",
    "rooms",
    "services",
    "notifications",
    "account",
    "shift-requests",
  ]);

export function isLiveReceptionSection(section: ReceptionSection): boolean {
  return LIVE_RECEPTION_SECTIONS.has(section);
}

export function isReceptionSectionAvailable(
  section: ReceptionSection,
): boolean {
  return LIVE_RECEPTION_SECTIONS.has(section);
}
