export type FaqCategoryId =
  "dat-lich" | "doi-huy-hoan" | "thanh-toan" | "ho-so-ket-qua" | "su-co";

export interface FaqItem {
  id: string;
  categoryId: FaqCategoryId;
  question: string;
  answer: string[];
  keywords?: string[];
}

export interface FaqCategory {
  id: FaqCategoryId;
  label: string;
  description: string;
}

export const FAQ_CATEGORIES: FaqCategory[] = [
  {
    id: "dat-lich",
    label: "Đặt lịch & đặt hộ",
    description:
      "Hướng dẫn đặt lịch từng bước, đặt hộ người thân và giới hạn đặt lịch.",
  },
  {
    id: "doi-huy-hoan",
    label: "Đổi/hủy lịch & hoàn tiền",
    description:
      "Quy định đổi giờ khám, hủy lịch trước 2 giờ và nhận tiền hoàn.",
  },
  {
    id: "thanh-toan",
    label: "Thanh toán payOS",
    description:
      "Quét mã QR thanh toán trực tuyến, đối soát và thanh toán tại quầy.",
  },
  {
    id: "ho-so-ket-qua",
    label: "Hồ sơ & kết quả",
    description:
      "Xem lại lượt khám, đơn thuốc, kết quả cận lâm sàng và bảo mật hồ sơ.",
  },
  {
    id: "su-co",
    label: "Xử lý sự cố cơ bản",
    description:
      "Cách khắc phục các lỗi thường gặp về OTP, chuyển khoản, đăng nhập và chọn giờ.",
  },
];

export const FAQ_ITEMS: FaqItem[] = [
  // 1. Đặt lịch & đặt hộ
  {
    id: "dat-lich-tung-buoc",
    categoryId: "dat-lich",
    question: "Làm thế nào để đặt lịch khám trực tuyến trên hệ thống?",
    answer: [
      "Bước 1: Đăng nhập tài khoản bệnh nhân (hoặc đăng ký tài khoản mới nếu bạn chưa có).",
      "Bước 2: Chọn mục Đặt lịch khám, sau đó chọn hồ sơ người khám (bản thân hoặc hồ sơ người thân đã tạo).",
      "Bước 3: Chọn dịch vụ khám, bác sĩ phụ trách, ngày khám và khung giờ dự kiến đến phòng khám.",
      "Bước 4: Kiểm tra lại thông tin và xác nhận đặt lịch. Ở bước cuối, bạn có thể đọc điều khoản để thanh toán trực tuyến qua payOS ngay hoặc chọn thanh toán sau tại quầy lễ tân.",
    ],
    keywords: ["huong dan", "cac buoc", "dang ky kham", "booking"],
  },
  {
    id: "dat-ho-nguoi-than",
    categoryId: "dat-lich",
    question:
      "Tôi có thể đặt lịch khám hộ cho người thân trong gia đình không?",
    answer: [
      "Có. Bạn có thể thêm hồ sơ người thân (cha mẹ, con cái, vợ/chồng...) trong mục Hồ sơ của tôi hoặc ngay tại bước chọn người khám khi đặt lịch.",
      "Mỗi hồ sơ người thân có lịch hẹn, lịch sử khám và đơn thuốc tách biệt rõ ràng nhưng đều quản lý chung trên tài khoản của bạn.",
    ],
    keywords: ["gia dinh", "nguoi nha", "bo me", "con cai", "ho so phu"],
  },
  {
    id: "gioi-han-dat-lich-ngay",
    categoryId: "dat-lich",
    question: "Một bệnh nhân được đặt tối đa bao nhiêu lịch hẹn trong 1 ngày?",
    answer: [
      "Mỗi hồ sơ bệnh nhân (tính riêng cho từng người, kể cả khi đặt hộ) được đặt tối đa 2 lịch hẹn trong cùng 1 ngày: tối đa 1 lịch ca sáng (trước 12:00) và 1 lịch ca chiều (từ 12:00 trở đi).",
      "Quy định này giúp đảm bảo sắp xếp tiếp đón hợp lý và tránh đặt trùng nhiều khung giờ trong cùng một buổi khám.",
    ],
    keywords: ["toi da", "2 lich", "ca sang", "ca chieu", "trung lich"],
  },
  {
    id: "y-nghia-khung-gio-kham",
    categoryId: "dat-lich",
    question:
      "Khung giờ tôi chọn khi đặt lịch có ý nghĩa gì? Cần đến trước bao lâu?",
    answer: [
      "Khung giờ bạn chọn là thời gian dự kiến đến phòng khám để quầy lễ tân chủ động tiếp đón và phân luồng phòng khám.",
      "Vui lòng có mặt trước giờ hẹn 15 phút và mang theo CCCD/hộ chiếu cùng thẻ BHYT (nếu có).",
    ],
    keywords: ["gio hen", "den som", "15 phut", "cccd", "bhyt"],
  },

  // 2. Đổi/hủy lịch & hoàn tiền
  {
    id: "quy-dinh-doi-lich",
    categoryId: "doi-huy-hoan",
    question: "Tôi muốn đổi ngày hoặc đổi giờ khám đã đặt thì làm thế nào?",
    answer: [
      "Mở chi tiết lịch hẹn trong mục Lịch hẹn và nhấn nút Đổi lịch hẹn. Bạn có thể tự đổi lịch trực tuyến cho cả lịch chưa thanh toán và lịch đã thanh toán.",
      "Mỗi lịch hẹn được đổi tối đa 2 lần, áp dụng khi còn ít nhất 2 giờ trước giờ khám và trong phạm vi cùng tuần lịch (Thứ 2 đến Chủ nhật) của lịch hiện tại.",
    ],
    keywords: ["doi gio", "doi ngay", "reschedule", "trong tuan", "2 lan"],
  },
  {
    id: "doi-lich-chieu-thu-6",
    categoryId: "doi-huy-hoan",
    question:
      "Nếu lịch hẹn rơi vào chiều Thứ 6 và không còn khung giờ nào khác trong tuần thì xử lý sao?",
    answer: [
      "Vì tính năng đổi lịch chỉ hỗ trợ trong cùng tuần lịch (Thứ 2–Chủ nhật), nếu không còn khung giờ phù hợp trong tuần đó, bạn chỉ cần nhấn Hủy lịch hẹn (trước giờ khám ít nhất 2 giờ) rồi đặt lịch mới cho tuần tiếp theo.",
      "Nếu lịch cũ đã thanh toán trước, hệ thống sẽ cho phép chọn hoàn 100% phí khám ngay khi bạn hủy trước mốc 2 giờ.",
    ],
    keywords: ["thu 6", "cuoi tuan", "het lich", "tuan sau"],
  },
  {
    id: "huy-lich-va-hoan-tien",
    categoryId: "doi-huy-hoan",
    question:
      "Điều kiện để được hủy lịch và hoàn lại phí khám đã thanh toán là gì?",
    answer: [
      "Bạn có thể tự hủy lịch hẹn khi còn ít nhất 2 giờ trước giờ khám. Với lịch đã thanh toán phí khám và hủy trước mốc 2 giờ (hoặc trường hợp phòng khám hủy lịch / bác sĩ báo bận không có bác sĩ thay thế), bạn được hoàn 100% phí khám.",
      "Bạn có thể chọn 1 trong 2 hình thức: nhận tiền mặt tại quầy lễ tân vào ngày làm việc đã hẹn, hoặc nhận chuyển khoản ngân hàng (có bước nhập mã OTP xác thực gửi về email).",
    ],
    keywords: [
      "hoan phi",
      "huy hen",
      "truoc 2 gio",
      "chuyen khoan",
      "tien mat",
    ],
  },
  {
    id: "thoi-gian-hoan-tien-va-72h",
    categoryId: "doi-huy-hoan",
    question:
      "Bao lâu tôi nhận được tiền hoàn chuyển khoản? Tôi có cần xác nhận đã nhận tiền không?",
    answer: [
      "Phòng khám sẽ chuyển khoản hoàn tiền vào tài khoản ngân hàng bạn đã cung cấp trong vòng 1–2 ngày làm việc kể từ khi gửi yêu cầu.",
      "Khi phòng khám thông báo đã hoàn tiền, trên chi tiết lịch hẹn sẽ hiển thị 2 nút: Đã nhận được tiền và Chưa nhận được. Bạn có 72 giờ để phản hồi; nếu bạn đã nhận tiền nhưng quên bấm xác nhận, hệ thống sẽ tự động xác nhận hoàn tất sau 72 giờ.",
    ],
    keywords: ["1-2 ngay", "72 gio", "tu dong xac nhan", "chua nhan duoc"],
  },

  // 3. Thanh toán payOS
  {
    id: "bat-buoc-thanh-toan-truoc",
    categoryId: "thanh-toan",
    question:
      "Tôi có bắt buộc phải thanh toán trực tuyến ngay khi đặt lịch không?",
    answer: [
      "Không bắt buộc. Lịch hẹn của bạn đã được xác nhận ngay sau khi hoàn tất đặt lịch.",
      "Bạn có thể thanh toán trực tuyến trước qua cổng payOS để tiết kiệm thời gian làm thủ tục khi đến khám, hoặc chọn thanh toán trực tiếp tại quầy lễ tân trước khi vào phòng khám.",
    ],
    keywords: ["tai quay", "tra sau", "thanh toan online", "xac nhan lich"],
  },
  {
    id: "huong-dan-quet-qr-payos",
    categoryId: "thanh-toan",
    question: "Cần lưu ý gì khi quét mã QR thanh toán qua payOS?",
    answer: [
      "Trước khi mở mã QR, hệ thống sẽ hiển thị Điều khoản thanh toán để bạn xem và xác nhận đồng ý.",
      "Khi chuyển khoản bằng ứng dụng ngân hàng, vui lòng giữ nguyên chính xác số tiền và nội dung chuyển khoản mà hệ thống tạo sẵn để giao dịch được đối soát tự động trong vài giây.",
    ],
    keywords: ["qr", "ngan hang", "noi dung chuyen khoan", "dieu khoan"],
  },
  {
    id: "hoan-tien-can-lam-sang",
    categoryId: "thanh-toan",
    question:
      "Các chỉ định cận lâm sàng (X-quang, siêu âm, xét nghiệm) đã đóng tiền nhưng chưa thực hiện có được hoàn không?",
    answer: [
      "Có. Đối với các chỉ định cận lâm sàng đã thanh toán nhưng chưa tiến hành thực hiện, bạn có thể báo với bác sĩ hoặc quầy lễ tân để hủy chỉ định và nhận hoàn tiền mặt tại quầy.",
    ],
    keywords: ["x-quang", "sieu am", "xet nghiem", "dich vu", "hoa don"],
  },

  // 4. Hồ sơ & kết quả
  {
    id: "xem-ho-so-don-thuoc",
    categoryId: "ho-so-ket-qua",
    question:
      "Tôi xem lại lịch sử khám, đơn thuốc và kết quả chẩn đoán hình ảnh ở đâu?",
    answer: [
      "Sau khi đăng nhập cổng bệnh nhân, bạn chọn mục Lượt khám để xem chi tiết từng lần khám, kết luận của bác sĩ và kết quả cận lâm sàng/chẩn đoán hình ảnh (khi đã được bác sĩ phát hành).",
      "Mục Đơn thuốc tổng hợp toàn bộ đơn thuốc đã kê theo từng lượt khám, kèm liều dùng và hướng dẫn sử dụng chi tiết.",
    ],
    keywords: ["luot kham", "don thuoc", "ket qua", "hinh anh", "x-quang"],
  },
  {
    id: "bao-mat-ho-so",
    categoryId: "ho-so-ket-qua",
    question:
      "Thông tin bệnh án và hình ảnh y tế của tôi có được bảo mật không?",
    answer: [
      "Toàn bộ thông tin cá nhân, hồ sơ khám bệnh, đơn thuốc và hình ảnh chẩn đoán chỉ cho phép chủ tài khoản hợp lệ và đội ngũ bác sĩ/kỹ thuật viên được phân công truy cập.",
      "Kết quả hình ảnh chỉ hiển thị cho bệnh nhân sau khi bác sĩ chuyên môn hoàn tất đọc kết quả và xác nhận phát hành.",
    ],
    keywords: ["quyen rieng tu", "benh an", "an toan", "phat hanh"],
  },

  // 5. Xử lý sự cố cơ bản
  {
    id: "su-co-khong-nhan-otp",
    categoryId: "su-co",
    question:
      "Tôi không nhận được mã OTP gửi về email khi xác thực hoặc yêu cầu hoàn tiền?",
    answer: [
      "Kiểm tra kỹ thư mục Spam / Thư rác hoặc tab Quảng cáo trong hộp thư email của bạn, đồng thời xác nhận địa chỉ email đăng ký tài khoản đang viết chính xác.",
      "Đợi khoảng 60 giây rồi bấm Gửi lại mã OTP. Nếu sau 2–3 lần vẫn không nhận được email, hãy liên hệ hotline phòng khám để được kiểm tra tài khoản.",
    ],
    keywords: ["otp", "email", "spam", "khong nhan duoc ma", "xac thuc"],
  },
  {
    id: "su-co-chuyen-khoan-chua-cap-nhat",
    categoryId: "su-co",
    question:
      "Tôi đã chuyển khoản payOS thành công nhưng màn hình vẫn báo Chưa thanh toán?",
    answer: [
      "Nhấn nút Kiểm tra trạng thái ngay trên màn hình thanh toán để hệ thống đồng bộ lại kết quả giao dịch từ ngân hàng.",
      "Nếu sau 1–2 phút trạng thái vẫn chưa cập nhật (ví dụ do nghẽn mạng ngân hàng hoặc nhập thiếu nội dung chuyển khoản), vui lòng chụp lại biên lai chuyển khoản và gọi hotline phòng khám hoặc xuất trình tại quầy lễ tân để đối soát thủ công.",
    ],
    keywords: [
      "payos",
      "chuyen khoan",
      "chua cap nhat",
      "kiem tra trang thai",
      "loi thanh toan",
    ],
  },
  {
    id: "su-co-quen-mat-khau",
    categoryId: "su-co",
    question:
      "Tôi quên mật khẩu hoặc không đăng nhập được vào tài khoản bệnh nhân?",
    answer: [
      "Tại màn hình Đăng nhập, chọn Quên mật khẩu và nhập email đã đăng ký để nhận hướng dẫn đặt lại mật khẩu mới.",
      "Lưu ý kiểm tra bàn phím (Caps Lock, bộ gõ tiếng Việt) và đảm bảo bạn dùng đúng email đã đăng ký ban đầu.",
    ],
    keywords: [
      "quen mat khau",
      "dang nhap",
      "login",
      "khoa tai khoan",
      "reset",
    ],
  },
  {
    id: "su-co-khong-chon-duoc-gio",
    categoryId: "su-co",
    question:
      "Vì sao tôi không đặt được thêm lịch trong cùng một ngày dù bác sĩ vẫn còn khung giờ trống?",
    answer: [
      "Hệ thống giới hạn mỗi hồ sơ bệnh nhân chỉ được đặt tối đa 1 lịch ca sáng (trước 12:00) và 1 lịch ca chiều (từ 12:00 trở đi) trong cùng một ngày.",
      "Nếu bạn đã có lịch ở ca sáng ngày đó, bạn chỉ có thể chọn khung giờ ở ca chiều (hoặc chọn sang ngày khác / đổi lịch hiện tại). Trường hợp đặt hộ người thân, hãy kiểm tra xem bạn đã chọn đúng hồ sơ người thân chưa.",
    ],
    keywords: ["khong dat duoc", "khung gio", "bi chan", "ca sang", "ca chieu"],
  },
  {
    id: "su-co-qua-moc-2-gio",
    categoryId: "su-co",
    question:
      "Nút Đổi lịch hẹn hoặc Hủy lịch hẹn bị khóa/không thao tác được là do đâu?",
    answer: [
      "Hệ thống chỉ cho phép tự đổi hoặc tự hủy lịch hẹn khi còn ít nhất 2 giờ trước giờ khám (và tối đa 2 lần đổi lịch).",
      "Khi đã vào sát giờ khám (dưới 2 giờ) hoặc bạn đã hết lượt đổi lịch, vui lòng gọi trực tiếp hotline phòng khám để lễ tân hỗ trợ xử lý.",
    ],
    keywords: ["nut bi khoa", "khong huy duoc", "khong doi duoc", "duoi 2 gio"],
  },
  {
    id: "su-co-chua-nhan-tien-hoan",
    categoryId: "su-co",
    question:
      "Đã quá 1–2 ngày làm việc hoặc hệ thống báo Đã hoàn tiền nhưng tôi chưa thấy tiền về tài khoản?",
    answer: [
      "Kiểm tra lại sao kê ngân hàng của số tài khoản đã đăng ký nhận hoàn tiền (lưu ý giao dịch cuối tuần/ngày lễ có thể chậm hơn).",
      "Nếu hệ thống đã báo hoàn tiền nhưng bạn chưa nhận được, hãy bấm nút Chưa nhận được ngay trên chi tiết lịch hẹn (trong vòng 72 giờ) và gọi hotline phòng khám kèm mã hóa đơn/mã lịch hẹn để bộ phận kế toán đối soát và xử lý ngay.",
    ],
    keywords: ["chua nhan tien", "hoan tien cham", "khieu nai", "doi soat"],
  },
];

/** Bỏ dấu tiếng Việt và đưa về chữ thường để tìm kiếm không phân biệt dấu. */
export function normalizeVietnamese(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .trim();
}
