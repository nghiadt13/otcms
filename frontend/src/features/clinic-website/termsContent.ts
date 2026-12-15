export type TermsSectionId =
  | "dat-lich"
  | "doi-lich"
  | "huy-hoan-tien"
  | "thanh-toan"
  | "bao-mat";

export interface TermsHighlight {
  value: string;
  label: string;
  hint: string;
  sectionId: TermsSectionId;
}

export interface TermsPoint {
  lead: string;
  detail: string;
}

export interface TermsSection {
  id: TermsSectionId;
  number: string;
  shortLabel: string;
  title: string;
  summary: string;
  points: TermsPoint[];
  callout?: {
    title: string;
    body: string;
  };
}

export const TERMS_HIGHLIGHTS: TermsHighlight[] = [
  {
    value: "2 lịch / ngày",
    label: "Giới hạn đặt lịch",
    hint: "Tối đa 1 ca sáng (< 12:00) & 1 ca chiều (≥ 12:00) / hồ sơ",
    sectionId: "dat-lich",
  },
  {
    value: "Trước 2 giờ",
    label: "Mốc đổi & hủy lịch",
    hint: "Tự đổi lịch tối đa 2 lần trong tuần hoặc hủy hoàn 100%",
    sectionId: "doi-lich",
  },
  {
    value: "1–2 ngày",
    label: "Chuyển khoản hoàn phí",
    hint: "Ngày làm việc; nhận tiền mặt tại quầy theo ngày đã chọn",
    sectionId: "huy-hoan-tien",
  },
  {
    value: "72 giờ",
    label: "Xác nhận nhận tiền",
    hint: "Tự động xác nhận hoàn tất nếu không có phản hồi sau 72 giờ",
    sectionId: "huy-hoan-tien",
  },
];

export const TERMS_SECTIONS: TermsSection[] = [
  {
    id: "dat-lich",
    number: "01",
    shortLabel: "Đặt lịch khám",
    title: "Quy định đặt lịch khám",
    summary:
      "Áp dụng cho cả lịch đặt cho bản thân và lịch đặt hộ người thân trong gia đình.",
    points: [
      {
        lead: "Giới hạn 2 lịch hẹn mỗi ngày cho mỗi hồ sơ",
        detail:
          "Mỗi hồ sơ bệnh nhân (tính riêng từng người, bao gồm đặt hộ) được đặt tối đa 1 lịch ca sáng (trước 12:00) và 1 lịch ca chiều (từ 12:00 trở đi) trong cùng một ngày.",
      },
      {
        lead: "Khung giờ dự kiến đến khám",
        detail:
          "Khung giờ bạn chọn là thời gian dự kiến đến phòng khám để quầy lễ tân tiếp đón. Vui lòng có mặt trước giờ hẹn 15 phút và mang theo CCCD/hộ chiếu cùng thẻ BHYT (nếu có).",
      },
      {
        lead: "Xác nhận ngay sau khi đặt",
        detail:
          "Lịch hẹn có hiệu lực ngay khi hoàn tất đặt lịch. Bạn có thể chọn thanh toán phí khám trực tuyến qua payOS hoặc thanh toán trực tiếp tại quầy lễ tân trước khi vào khám.",
      },
    ],
  },
  {
    id: "doi-lich",
    number: "02",
    shortLabel: "Đổi lịch hẹn",
    title: "Quy định đổi lịch hẹn",
    summary:
      "Hỗ trợ tự đổi giờ hoặc ngày khám trực tuyến cho cả lịch chưa thanh toán và đã thanh toán.",
    points: [
      {
        lead: "Tối đa 2 lần đổi trước mốc 2 giờ",
        detail:
          "Bệnh nhân có thể tự đổi lịch hẹn trực tuyến tối đa 2 lần cho mỗi lịch khi còn ít nhất 2 giờ trước giờ khám.",
      },
      {
        lead: "Phạm vi đổi trong cùng tuần lịch",
        detail:
          "Lịch mới cần nằm trong cùng tuần lịch (Thứ 2 đến Chủ nhật) của lịch hẹn hiện tại.",
      },
    ],
    callout: {
      title: "Lưu ý khi lịch rơi vào cuối tuần làm việc (ví dụ chiều Thứ 6)",
      body: "Nếu không còn khung giờ trống nào khác trong cùng tuần, bạn vui lòng hủy lịch (được hoàn 100% phí nếu đã thanh toán và còn ít nhất 2 giờ) rồi đặt lịch mới cho tuần tiếp theo.",
    },
  },
  {
    id: "huy-hoan-tien",
    number: "03",
    shortLabel: "Hủy lịch & hoàn tiền",
    title: "Chính sách hủy lịch & hoàn tiền",
    summary:
      "Quy định về thời điểm tự hủy lịch, hình thức hoàn tiền và thời hạn xác nhận đã nhận tiền.",
    points: [
      {
        lead: "Tự hủy lịch trước giờ khám ít nhất 2 giờ",
        detail:
          "Bạn có thể tự hủy lịch trực tuyến khi còn tối thiểu 2 giờ trước giờ hẹn. Sau mốc 2 giờ này, vui lòng liên hệ trực tiếp hotline phòng khám để được hỗ trợ.",
      },
      {
        lead: "Hoàn 100% phí khám đã thanh toán",
        detail:
          "Áp dụng khi bạn hủy trước giờ khám ít nhất 2 giờ, hoặc khi phòng khám hủy lịch / bác sĩ báo bận không có bác sĩ thay thế. Bạn được chọn nhận tiền mặt tại quầy lễ tân (theo ngày làm việc đã hẹn) hoặc nhận chuyển khoản ngân hàng (có xác thực OTP qua email).",
      },
      {
        lead: "Thời gian xử lý chuyển khoản 1–2 ngày làm việc",
        detail:
          "Phòng khám sẽ chuyển khoản hoàn tiền trong vòng 1–2 ngày làm việc kể từ khi gửi yêu cầu. Nếu quá thời gian trên vẫn chưa nhận được tiền, vui lòng gọi hotline phòng khám để đối soát.",
      },
      {
        lead: "Hoàn tiền chỉ định cận lâm sàng chưa thực hiện",
        detail:
          "Với các chỉ định cận lâm sàng đã thanh toán nhưng chưa tiến hành thực hiện, bạn có thể yêu cầu hủy chỉ định và nhận hoàn tiền mặt tại quầy lễ tân.",
      },
    ],
    callout: {
      title: "Tự động xác nhận hoàn tiền sau 72 giờ",
      body: "Sau khi phòng khám thông báo đã hoàn tiền, bạn có 72 giờ để bấm xác nhận đã nhận tiền hoặc báo chưa nhận được trên hệ thống. Nếu quá 72 giờ không có phản hồi, hệ thống sẽ tự động ghi nhận giao dịch hoàn tiền đã hoàn tất.",
    },
  },
  {
    id: "thanh-toan",
    number: "04",
    shortLabel: "Thanh toán payOS",
    title: "Thanh toán trực tuyến",
    summary:
      "Hướng dẫn và nguyên tắc đối soát giao dịch qua cổng thanh toán payOS.",
    points: [
      {
        lead: "Cổng thanh toán payOS tự động đối soát",
        detail:
          "Hóa đơn và lịch hẹn được cập nhật trạng thái Đã thanh toán ngay khi hệ thống nhận xác nhận giao dịch thành công từ cổng payOS.",
      },
      {
        lead: "Giữ đúng số tiền và nội dung chuyển khoản",
        detail:
          "Khi quét mã QR, vui lòng nhập chính xác số tiền và nội dung chuyển khoản mà hệ thống tạo sẵn để giao dịch được tự động ghi nhận nhanh chóng.",
      },
    ],
  },
  {
    id: "bao-mat",
    number: "05",
    shortLabel: "Bảo mật & hỗ trợ",
    title: "Bảo mật hồ sơ y tế & Liên hệ hỗ trợ",
    summary:
      "Cam kết bảo vệ quyền riêng tư bệnh án và kênh tiếp nhận hỗ trợ chính thức.",
    points: [
      {
        lead: "Kiểm soát quyền truy cập nghiêm ngặt",
        detail:
          "Mọi thông tin cá nhân, lịch sử khám bệnh, đơn thuốc và kết quả cận lâm sàng/chẩn đoán hình ảnh được bảo mật và chỉ cấp quyền truy cập cho chủ hồ sơ hợp lệ cùng đội ngũ chuyên môn phụ trách.",
      },
      {
        lead: "Kênh tiếp nhận thắc mắc và khiếu nại",
        detail:
          "Mọi thắc mắc về lịch hẹn, hoàn tiền hoặc phản ánh chất lượng dịch vụ, vui lòng liên hệ trực tiếp bộ phận lễ tân qua số hotline hoặc email chính thức của phòng khám.",
      },
    ],
  },
];
