// Nội dung thông báo của UC01, UC02, UC06. Chép đúng từ `docs/appendix-rules.md`
// (mục 4.2). Các mã LOGIN_* mô tả lỗi riêng của bước đăng nhập.
export const authMessages = {
  "MSG-01":
    "Không thể đăng nhập bằng thông tin này. Vui lòng kiểm tra và thử lại.",
  LOGIN_ACCOUNT_NOT_FOUND: "Tài khoản không tồn tại.",
  LOGIN_WRONG_PASSWORD: "Mật khẩu sai.",
  LOGIN_ACCOUNT_LOCKED:
    "Tài khoản tạm khóa do nhập sai mật khẩu nhiều lần. Vui lòng thử lại sau.",
  "MSG-02":
    "Nếu email này thuộc tài khoản có thể khôi phục, hướng dẫn đặt lại mật khẩu sẽ được gửi.",
  "MSG-03": "Mật khẩu đã được cập nhật. Vui lòng đăng nhập bằng mật khẩu mới.",
  "MSG-04":
    "Không thể hoàn tất yêu cầu. Vui lòng thử lại sau hoặc bắt đầu lại.",
  "MSG-08":
    "Không thể hoàn tất yêu cầu với thông tin hiện tại. Vui lòng kiểm tra và thử lại.",
  "MSG-09": "Nếu thông tin đăng ký hợp lệ, hướng dẫn xác minh sẽ được gửi.",
  "MSG-77":
    "Mã OTP không đúng hoặc đã hết hạn. Vui lòng nhập lại hoặc yêu cầu mã mới.",
  "MSG-10": "Tài khoản bệnh nhân đã được xác minh.",
} as const;

export type AuthMessageCode = keyof typeof authMessages;
