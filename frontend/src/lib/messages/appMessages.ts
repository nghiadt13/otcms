import { isApiError, type MsgCode } from "@/lib/api/apiError";

// Bảng MSG duy nhất cho FE. Câu chữ lấy nguyên văn từ bảng MSG của R3 Drive (23/10/2026);
// appendix-rules.md là bản cũ, không dùng. Tham số dạng `{tên}` được thay bởi
// `formatAppMessage`. Phase khác thêm mã: chỉ thêm dòng mới vào cuối bảng, câu chữ đúng R3,
// không bịa mã mới.
export const APP_MESSAGES: Record<string, string> = {
  "MSG-04":
    "Không thể hoàn tất yêu cầu. Vui lòng thử lại sau hoặc bắt đầu lại.",
  "MSG-05": "Thông tin tài khoản đã được cập nhật.",
  "MSG-06": "Vui lòng điền đầy đủ thông tin cá nhân để tiếp tục.",
  "MSG-07": "Mật khẩu đã được thay đổi.",
  "MSG-08":
    "Không thể hoàn tất yêu cầu với thông tin hiện tại. Vui lòng kiểm tra và thử lại.",
  "MSG-11":
    "Đã tạo tài khoản {accountRole} với tên đăng nhập {username}. Mật khẩu khởi tạo chỉ hiển thị một lần.",
  "MSG-12": "Thông tin không hợp lệ. Vui lòng kiểm tra và nhập lại.",
  "MSG-13":
    "Tên đăng nhập này đã được sử dụng. Vui lòng chọn tên đăng nhập khác.",
  "MSG-14":
    "Bạn không có quyền thực hiện thao tác này hoặc tài khoản không còn khả dụng.",
  "MSG-15": "Trạng thái tài khoản đã được cập nhật thành {status}.",
  "MSG-16":
    "Không thể hoàn tất yêu cầu. Hãy tải lại trạng thái trước khi thử lại.",
  "MSG-22":
    "Thông tin hồ sơ nhân viên chưa hợp lệ. Vui lòng kiểm tra và chỉnh sửa.",
  "MSG-23":
    "Không thể thực hiện thao tác với hồ sơ nhân viên này. Vui lòng kiểm tra lại hoặc liên hệ quản trị viên.",
  "MSG-24": "Bác sĩ này hiện không khả dụng. Vui lòng chọn bác sĩ khác.",
  "MSG-25":
    "Không có giờ hẹn trống trong khoảng thời gian đã chọn. Vui lòng chọn thời gian khác.",
  "MSG-27":
    "Đã chuyển lịch hẹn sang bác sĩ {doctor}. Bệnh nhân sẽ nhận được thông báo.",
  "MSG-29":
    "Không thể thực hiện với lịch hẹn hoặc thông tin đã chọn. Vui lòng kiểm tra lại.",
  "MSG-32":
    "Lịch hẹn này không còn đủ điều kiện để hủy hoặc chuyển bác sĩ. Vui lòng liên hệ phòng khám.",
  "MSG-33": "Không thể truy cập ca làm việc này. Vui lòng kiểm tra lại.",
  "MSG-34":
    "Thông tin ca làm việc chưa hợp lệ. Vui lòng kiểm tra và chỉnh sửa.",
  "MSG-35":
    "Ca làm việc bị trùng hoặc nhân viên không thể nhận ca này. Vui lòng chọn phương án khác.",
  "MSG-36":
    "Ca làm việc còn lịch hẹn bị ảnh hưởng. Vui lòng chuyển các lịch hẹn sang bác sĩ khác hoặc hủy trước.",
  "MSG-42": "Không thể thực hiện thao tác này với trạng thái hiện tại.",
  "MSG-50":
    "Bạn không có quyền xem hoặc thực hiện thao tác này, hoặc thông tin không còn khả dụng.",
  "MSG-54": "Tiêu chí tìm kiếm không hợp lệ. Vui lòng kiểm tra lại.",
  "MSG-56":
    "Lượt khám hoặc đánh giá này không đủ điều kiện cho thao tác đã chọn.",
  "MSG-57":
    "Nội dung đánh giá hoặc phản hồi không hợp lệ. Vui lòng kiểm tra lại.",
  "MSG-58": "Đã cập nhật trạng thái hiển thị của đánh giá.",
  "MSG-59": "Đã lưu phản hồi của phòng khám.",
  "MSG-60": "Đã đánh dấu thông báo là đã đọc.",
  "MSG-61": "Đã lưu thông tin phòng.",
  "MSG-62":
    "Thông tin phòng hoặc dịch vụ được hỗ trợ không hợp lệ. Vui lòng kiểm tra lại.",
  "MSG-63": "Đã cập nhật trạng thái phòng thành {status}.",
  "MSG-64":
    "Phòng đang được sử dụng hoặc đã được phân công. Vui lòng kiểm tra trước khi đổi trạng thái.",
  "MSG-65": "Đã lưu thông tin dịch vụ.",
  "MSG-66":
    "Thông tin dịch vụ không hợp lệ hoặc trùng với dịch vụ hiện có. Vui lòng kiểm tra lại.",
  "MSG-67": "Dịch vụ đã được ngừng cung cấp cho lượt đặt mới.",
  "MSG-68": "Nội dung trên website đã được cập nhật.",
  "MSG-69": "Nội dung chưa hợp lệ để đăng. Vui lòng kiểm tra lại.",
  "MSG-70": "Đã đăng thông báo cho nhóm người nhận đã chọn.",
  "MSG-71":
    "Nội dung hoặc nhóm nhận thông báo không hợp lệ. Vui lòng kiểm tra lại.",
  "MSG-72": "Kỳ báo cáo hoặc loại báo cáo không hợp lệ. Vui lòng chọn lại.",
  "MSG-73": "Báo cáo đã sẵn sàng để xem hoặc xuất.",
  "MSG-80":
    "Giá trị chỉ số không hợp lệ. Vui lòng kiểm tra lại giá trị và đơn vị.",
  // MSG-89 không có trong R3 (R3 MSG-89 là thông báo khác). Giữ tạm cho luồng Báo cho bệnh nhân còn trong FE; xóa khi bỏ luồng (plan 261117-1128 phase 03, B7).
  "MSG-89":
    "Bác sĩ của lịch hẹn {date} {time} không thể khám và chưa có bác sĩ thay thế. Bạn có thể hủy lịch hẹn trong mục Lịch hẹn. Phí khám đã thanh toán trực tuyến không được hoàn lại.",
  "MSG-86": "Đã lưu thay đổi hồ sơ nhân viên.",
  "MSG-87": "Đã cập nhật ca làm việc.",
  // MSG-90: R3 đặt {patient name} (có dấu cách); đổi thành {patientName} vì formatAppMessage
  // chỉ thay tên tham số dạng \w+.
  "MSG-90":
    "Lịch hẹn ngày {date} lúc {time} của {patientName} được chuyển sang bác sĩ {doctor}.",
  "MSG-92":
    "Tên hoặc mã phòng này đã được dùng cho phòng khác. Vui lòng chọn tên hoặc mã khác.",
  // Khu bệnh nhân (plan 261024-0512 phase 00), câu chữ theo R3 Drive.
  "MSG-17": "Thông tin hồ sơ chưa hợp lệ. Vui lòng kiểm tra và nhập lại.",
  DEPENDENT_CITIZEN_ID_MATCHES_OWNER:
    "Số CCCD của thành viên không được trùng với số CCCD của chủ tài khoản.",
  "MSG-21":
    "Không thể quản lý hồ sơ người phụ thuộc này. Vui lòng kiểm tra lại mối quan hệ chăm sóc.",
  "MSG-26": "Đã đặt lịch khám thành công.",
  "MSG-28": "Đã hủy lịch hẹn khám.",
  "MSG-30": "Giờ hẹn đã chọn không còn trống. Vui lòng chọn giờ khác.",
  "MSG-31": "Thông tin đặt lịch chưa hợp lệ. Vui lòng kiểm tra và nhập lại.",
  "MSG-40": "Bạn không có quyền truy cập hoặc thực hiện thao tác này.",
  "MSG-41":
    "Không tìm thấy thông tin cần xử lý hoặc thông tin không còn khả dụng.",
  "MSG-49":
    "Không thể thanh toán các khoản đã chọn. Vui lòng kiểm tra lại trạng thái.",
  "MSG-51": "Thanh toán đã được xác nhận. Phiếu thu đã được tạo.",
  "MSG-52":
    "Giao dịch đang chờ xác nhận. Vui lòng kiểm tra lại trạng thái thanh toán sau.",
  "MSG-53":
    "Thanh toán không thành công. Vui lòng chọn cách thanh toán khác hoặc thử lại.",
  "MSG-55": "Đã gửi đánh giá. Đánh giá sẽ hiển thị sau khi được duyệt.",
  "MSG-77":
    "Mã OTP không đúng hoặc đã hết hạn. Vui lòng nhập lại hoặc yêu cầu mã mới.",
  "MSG-82":
    "Lượt khám ngày {date} của {patient name} đã đóng ở trạng thái chưa hoàn tất. Ảnh và kết quả xét nghiệm đã được công bố; các chỉ định chưa thực hiện đã bị hủy; khoản đã thanh toán không được hoàn.",
  "MSG-84": "Đã lưu thông tin hồ sơ bệnh nhân.",
  "MSG-85": "Đã gỡ hồ sơ này khỏi danh sách hồ sơ bạn quản lý.",
  // Khu Lễ tân (plan 261024-0512 phase 00 / plan lễ tân phase 00), câu chữ theo R3 Drive.
  "MSG-18":
    "Chưa xác định được đúng hồ sơ bệnh nhân. Vui lòng hỏi thêm họ tên hoặc số CCCD/định danh.",
  NATIONAL_ID_DUPLICATE:
    "Số CCCD/Mã định danh đã tồn tại ở một hồ sơ khác. Vui lòng kiểm tra lại hoặc để trống.",
  DEPENDENT_LIMIT_REACHED: "Mỗi tài khoản chỉ được thêm tối đa 6 thành viên.",
  PATIENT_SESSION_BOOKING_LIMIT:
    "Mỗi bệnh nhân chỉ được đặt tối đa 1 lịch ca sáng (trước 12:00) và 1 lịch ca chiều (từ 12:00) trong cùng một ngày.",
  "MSG-37":
    "Không thể tiếp nhận lượt khám này. Vui lòng kiểm tra trạng thái lịch hẹn hoặc lượt khám.",
  "MSG-38":
    "Không thể xem danh sách chờ hoặc lượt khám này. Vui lòng tải lại và kiểm tra quyền truy cập.",
  "MSG-39":
    "Thông tin chưa hợp lệ hoặc chưa đầy đủ. Vui lòng kiểm tra và thử lại.",
  "MSG-48": "Đã ghi nhận thanh toán {amount}. Phiếu thu đã được tạo.",
  // Khu Lễ tân /reception (gộp nhánh thien-quang 25/10/2026), câu chữ theo R3 Drive.
  "MSG-19":
    "Không thể truy cập hồ sơ bệnh nhân này. Vui lòng kiểm tra lại thông tin hoặc quyền truy cập.",
  "MSG-20":
    "Thông tin tiền sử bệnh chưa hợp lệ. Vui lòng kiểm tra và chỉnh sửa.",
  "MSG-43": "Thông tin lượt khám đã được cập nhật.",
  // Khu Bác sĩ /doctor (khám bệnh), câu chữ theo R3 Drive.
  "MSG-44": "Thông tin khám bệnh đã được lưu.",
  "MSG-45": "Thông tin cận lâm sàng đã được cập nhật.",
  "MSG-46": "Đã hủy chỉ định.",
  "MSG-47":
    "Tệp không hợp lệ hoặc không khớp với hồ sơ cần xử lý. Vui lòng kiểm tra và thử lại.",
  "MSG-76": "Đã lưu sửa đổi kết quả. Phiếu kết quả phiên bản mới đã được tạo.",
  "MSG-81":
    "Chưa thể hoàn tất khám: cần có chẩn đoán chính và mọi chỉ định đã có kết quả (kể cả kết quả đọc phim) hoặc đã hủy.",
  "MSG-88": "Đã tiếp nhận bệnh nhân. Số thứ tự {number}, phòng {room}.",
  "MSG-93":
    "Phí khám đã thanh toán có thể hủy và chọn hoàn tiền (tại quầy hoặc chuyển khoản) khi còn ít nhất 2 giờ trước giờ hẹn. Chỉ định cận lâm sàng đã thanh toán nhưng chưa thực hiện có thể hủy và được hoàn tiền mặt tại quầy. Vui lòng kiểm tra kỹ trước khi thanh toán hoặc hủy.",
  "MSG-94":
    "Bạn chưa thanh toán phí khám nên chưa thể tiếp nhận. Vui lòng thanh toán trực tuyến hoặc tại quầy lễ tân.",
  "MSG-95":
    "Chỉ định chưa được thanh toán nên chưa thể tiếp nhận. Vui lòng đề nghị bệnh nhân thanh toán tại quầy.",
  "MSG-96": "Đã ghi nhận hoàn tiền {amount} cho {patientName}.",
  "MSG-97":
    "Lịch hẹn ngày {date} đã bị hủy bởi phòng khám. Khoản phí đã thanh toán sẽ được hoàn lại, phòng khám sẽ liên hệ với bạn.",
  "MSG-78":
    "Kết quả khám ngày {date} của {patientName} đã được công bố. Vui lòng đăng nhập để xem.",
  // MSG-83: R3 đặt {patient code} và {change} (có dấu cách); đổi thành {patientCode} vì formatAppMessage
  // chỉ thay tên tham số dạng \w+.
  "MSG-83":
    "Lượt khám của bệnh nhân {patientCode} có thay đổi: {change}. Vui lòng xem lại.",
  "MSG-79":
    "Phiếu kết quả khám ngày {date} của {patientName} đã có phiên bản mới. Vui lòng xem lại.",
};

/** Thay `{tham số}` trong câu MSG. Tham số thiếu giữ nguyên để dễ phát hiện. */
export function formatAppMessage(
  code: MsgCode,
  params?: Record<string, string | number>,
): string {
  const template = APP_MESSAGES[code] ?? APP_MESSAGES["MSG-04"];
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    params && key in params ? String(params[key]) : match,
  );
}

const DETAILED_BACKEND_MESSAGE_CODES = new Set<string>([
  "MSG-12",
  "MSG-16",
  "MSG-29",
  "MSG-33",
  "MSG-34",
  "MSG-35",
  "MSG-36",
  "MSG-40",
  "MSG-41",
  "MSG-42",
]);

/** Chuỗi hiển thị cho một lỗi bất kỳ: ưu tiên message tiếng Việt cụ thể từ BE cho nhóm lỗi lịch/ca, còn lại → bảng MSG hoặc MSG-04. */
export function messageFromError(error: unknown): string {
  const resolvedCode = isApiError(error)
    ? (error.code ?? error.errorCode)
    : undefined;
  if (
    isApiError(error) &&
    resolvedCode &&
    DETAILED_BACKEND_MESSAGE_CODES.has(resolvedCode) &&
    error.message &&
    !/^API trả về mã \d+\.$/.test(error.message) &&
    /[^\u0000-\u007F]/.test(error.message)
  ) {
    return error.message;
  }
  if (isApiError(error) && resolvedCode && resolvedCode in APP_MESSAGES)
    return formatAppMessage(resolvedCode as MsgCode, error.params);
  if (isApiError(error) && error.status === 404)
    return formatAppMessage("MSG-41");
  if (isApiError(error) && error.status === 403)
    return formatAppMessage("MSG-40");
  return formatAppMessage("MSG-04");
}
