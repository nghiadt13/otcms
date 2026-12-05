import { apiBaseUrl } from "@/lib/api/apiBaseUrl";
import {
  AuthSessionError,
  signInWithPassword,
  type AuthSession,
} from "@/lib/auth/authSession";
import { fetchCurrentAccount } from "@/lib/auth/currentAccountApi";
import { AuthRequestError, type PatientRegistrationInput } from "../types/auth";

// Authentication, registration and password recovery call the Spring backend.
export { requestPasswordReset, resetPassword } from "./passwordRecoveryApi";

function loginError(cause: unknown): AuthRequestError {
  if (!(cause instanceof AuthSessionError) || cause.status !== 401) {
    return new AuthRequestError("MSG-04");
  }
  if (
    cause.code === "LOGIN_ACCOUNT_NOT_FOUND" ||
    cause.code === "LOGIN_WRONG_PASSWORD" ||
    cause.code === "LOGIN_ACCOUNT_LOCKED"
  ) {
    return new AuthRequestError(cause.code);
  }
  return new AuthRequestError("MSG-01");
}

export async function signIn(
  email: string,
  password: string,
  rememberMe?: boolean,
): Promise<void> {
  try {
    await signInWithPassword("patient", email, password, rememberMe);
  } catch (cause) {
    throw loginError(cause);
  }
  // Nạp sẵn tên người dùng từ backend để trang chủ hiện ngay ở header. Không chặn đăng nhập
  // nếu lần đọc này lỗi: header tự đọc lại và ghi log.
  await fetchCurrentAccount().catch((error: unknown) => {
    console.error("Không đọc được tài khoản sau đăng nhập", error);
  });
}

// Đăng nhập nội bộ sử dụng cùng cách ánh xạ lỗi với đăng nhập bệnh nhân.
export async function signInStaff(
  email: string,
  password: string,
  rememberMe?: boolean,
): Promise<AuthSession> {
  let session: AuthSession;
  try {
    session = await signInWithPassword("staff", email, password, rememberMe);
  } catch (cause) {
    throw loginError(cause);
  }
  // Nạp sẵn tên backend để header có dữ liệu ngay; nếu đọc thất bại, đăng nhập vẫn thành công.
  if (!session.mustChangePassword)
    await fetchCurrentAccount().catch((error: unknown) => {
      console.error("Không đọc được tài khoản sau đăng nhập", error);
    });
  return session;
}

export async function signInAdministrator(
  username: string,
  password: string,
  rememberMe?: boolean,
): Promise<import("@/lib/auth/authSession").AuthSession> {
  try {
    return await signInWithPassword(
      "administrator",
      username,
      password,
      rememberMe,
    );
  } catch (cause) {
    throw loginError(cause);
  }
}

// --- UC06: đăng ký qua backend -------------------------------------------

// Ba endpoint này backend miễn CSRF và không cần phiên (SecurityConfig), nên gọi fetch thẳng,
// không đi qua `apiRequest`. Đăng ký xong chưa đăng nhập: người dùng đăng nhập ở bước sau.
async function registrationRequest(path: string, body: unknown): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}${path}`, {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new AuthRequestError("MSG-04");
  }
  if (response.ok) return;
  const result = await response.json().catch(() => ({}));
  if (
    result?.error?.code === "OTP_INVALID_OR_EXPIRED" ||
    result?.error?.code === "MSG-77"
  )
    throw new AuthRequestError("MSG-77");
  throw new AuthRequestError(response.status === 400 ? "MSG-08" : "MSG-04");
}

/** POST /api/auth/patient/register (202). Ngày sinh, giới tính, SĐT thuộc hồ sơ nên không gửi ở đây. */
export async function registerPatient(
  input: PatientRegistrationInput,
): Promise<void> {
  await registrationRequest("/api/auth/patient/register", {
    fullName: input.fullName.trim(),
    email: input.email.trim(),
    password: input.password,
    confirmPassword: input.confirmPassword,
    patientConsent: input.consent,
  });
}

/** POST /api/auth/patient/verify-email (204). */
export async function verifyRegistrationEmail(
  email: string,
  code: string,
): Promise<void> {
  await registrationRequest("/api/auth/patient/verify-email", {
    email: email.trim(),
    otp: code,
  });
}

/** POST /api/auth/patient/resend-otp (202). */
export async function resendRegistrationCode(email: string): Promise<void> {
  await registrationRequest("/api/auth/patient/resend-otp", {
    email: email.trim(),
  });
}
