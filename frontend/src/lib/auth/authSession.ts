import { apiBaseUrl } from "@/lib/api/apiBaseUrl";

// Phiên đăng nhập do backend (Spring) cấp, không qua Supabase Auth.
// - Access token (JWT, sống ngắn) chỉ nằm trong bộ nhớ của tab; không ghi localStorage để XSS không đọc được.
// - Refresh token nằm trong cookie httpOnly do backend đặt; JavaScript không đọc được, chỉ gửi kèm bằng
//   `credentials: "include"`.
// - /refresh và /logout cần CSRF: gửi token lấy từ GET /api/auth/csrf trong header X-CSRF-TOKEN.
// - Tải lại trang làm mất access token; `getAccessToken` tự lấy lại bằng refresh cookie.

// Khớp enum AccountType của backend.
export type AccountType =
  | "PATIENT"
  | "RECEPTIONIST"
  | "DOCTOR"
  | "LAB_TECHNICIAN"
  | "IMAGING_TECHNICIAN"
  | "OWNER"
  | "ADMIN";
export type LoginKind = "patient" | "staff" | "administrator";

type SessionTokenBody = {
  accessToken: string;
  expiresIn: number;
  accountId: string;
  accountType: AccountType;
  mustChangePassword?: boolean;
};

export type AuthSession = {
  accessToken: string;
  /** Mốc hết hạn (ms, đồng hồ trình duyệt). */
  expiresAt: number;
  accountId: string;
  accountType: AccountType;
  mustChangePassword: boolean;
};

/** Lỗi đăng nhập/phiên: `status` là mã HTTP, 0 là lỗi mạng. */
export class AuthSessionError extends Error {
  constructor(
    public readonly status: number,
    public readonly code?: string,
  ) {
    super(`Xác thực thất bại (${status}).`);
    this.name = "AuthSessionError";
  }
}

// Làm mới trước khi hết hạn để request đang bay không bị 401.
const EXPIRY_MARGIN_MS = 30_000;
// Cờ "từng đăng nhập" để khách chưa đăng nhập không gọi refresh vô ích ở mỗi trang công khai.
// Không phải bí mật và không cấp quyền gì: quyền do cookie và backend quyết định.
const HINT_KEY = "otcms.auth.hasSession";

let current: AuthSession | null = null;
let csrfToken: string | null = null;
let refreshing: Promise<AuthSession | null> | null = null;

function readHint(): boolean {
  try {
    return window.localStorage.getItem(HINT_KEY) === "1";
  } catch {
    return false;
  }
}

function writeHint(value: boolean) {
  try {
    if (value) window.localStorage.setItem(HINT_KEY, "1");
    else window.localStorage.removeItem(HINT_KEY);
  } catch {
    // Trình duyệt chặn bộ nhớ cục bộ: bỏ qua, phiên vẫn dùng được trong tab này.
  }
}

function setSession(body: SessionTokenBody): AuthSession {
  current = {
    accessToken: body.accessToken,
    expiresAt: Date.now() + body.expiresIn * 1000,
    accountId: body.accountId,
    accountType: body.accountType,
    mustChangePassword: body.mustChangePassword ?? false,
  };
  writeHint(true);
  return current;
}

function clearSession() {
  current = null;
  csrfToken = null;
  writeHint(false);
}

/** Discard local identity after the backend invalidates sessions during recovery. */
export function clearLocalAuthSession(): void {
  clearSession();
}

async function post(path: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(`${apiBaseUrl}${path}`, {
      method: "POST",
      credentials: "include",
      cache: "no-store",
      ...init,
    });
  } catch {
    throw new AuthSessionError(0);
  }
}

async function loadCsrfToken(): Promise<string> {
  if (csrfToken) return csrfToken;
  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}/api/auth/csrf`, {
      credentials: "include",
      cache: "no-store",
    });
  } catch {
    throw new AuthSessionError(0);
  }
  if (!response.ok) throw new AuthSessionError(response.status);
  const body = (await response.json()) as { csrfToken: string };
  csrfToken = body.csrfToken;
  return csrfToken;
}

/**
 * Token CSRF cho request ghi dữ liệu (POST/PUT/DELETE) tới /api/v1: backend bật CSRF kiểu cookie
 * nên mọi request đó phải kèm header `X-CSRF-TOKEN` khớp cookie `XSRF-TOKEN`. `refresh` bỏ bản
 * đã nhớ để lấy token mới (khi backend báo 403 do cookie lệch).
 */
export async function getCsrfToken(refresh = false): Promise<string> {
  if (refresh) csrfToken = null;
  return loadCsrfToken();
}

/**
 * Token CSRF đang nhớ trong bộ nhớ, không gọi mạng; `null` khi chưa lấy. Cho nơi cần header CSRF mà
 * không chờ được bất đồng bộ (yêu cầu `fetch` keepalive lúc `pagehide`). Luôn đọc lúc gửi chứ đừng chụp
 * trước: mỗi request ghi dữ liệu đi qua `apiRequest` lấy token mới (`getCsrfToken(true)`) làm đổi cookie.
 */
export function peekCsrfToken(): string | null {
  return csrfToken;
}

/**
 * Đăng nhập email + mật khẩu qua backend; thành công thì giữ access token trong bộ nhớ.
 * `rememberMe`: true thì cookie phiên bền 7 ngày, false thì hết khi đóng trình duyệt; bỏ trống thì
 * không gửi và backend coi như ghi nhớ. Mật khẩu không bao giờ được lưu ở trình duyệt.
 */
export async function signInWithPassword(
  kind: LoginKind,
  identifier: string,
  password: string,
  rememberMe?: boolean,
): Promise<AuthSession> {
  const administrator = kind === "administrator";
  const response = await post(
    administrator
      ? "/api/auth/staff/administrator/login"
      : `/api/auth/${kind}/login`,
    {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        administrator || kind === "staff"
          ? { username: identifier.trim(), password, rememberMe }
          : { email: identifier.trim(), password, rememberMe },
      ),
    },
  );
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new AuthSessionError(response.status, body?.error?.code);
  }
  csrfToken = null; // phiên mới: lấy lại CSRF khi cần
  return setSession((await response.json()) as SessionTokenBody);
}

async function requestRefresh(): Promise<AuthSession | null> {
  // Thử lại một lần: CSRF cũ có thể lệch cookie sau khi backend cấp lại.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const response = await post("/api/auth/refresh", {
      headers: { "X-CSRF-TOKEN": await loadCsrfToken() },
    });
    if (response.ok)
      return setSession((await response.json()) as SessionTokenBody);
    if (response.status === 403 && attempt === 0) {
      csrfToken = null;
      continue;
    }
    if (response.status === 401 || response.status === 403) {
      clearSession();
      return null;
    }
    throw new AuthSessionError(response.status);
  }
  return null;
}

const REFRESH_LOCK_NAME = "otcms-auth-refresh";

async function runRefreshExclusively<T>(task: () => Promise<T>): Promise<T> {
  if (typeof navigator !== "undefined" && navigator?.locks) {
    return await navigator.locks.request(REFRESH_LOCK_NAME, task);
  }
  return task();
}

/** Gộp nhiều lời gọi đồng thời thành một lần refresh (backend xoay refresh token mỗi lần). */
export function refreshSession(): Promise<AuthSession | null> {
  refreshing ??= runRefreshExclusively(requestRefresh).finally(() => {
    refreshing = null;
  });
  return refreshing;
}

/** Phiên hiện có: dùng bộ nhớ nếu còn hạn, nếu không thì refresh bằng cookie. `null` = chưa đăng nhập. */
export async function getSession(): Promise<AuthSession | null> {
  if (current && current.expiresAt - EXPIRY_MARGIN_MS > Date.now())
    return current;
  if (!current && !readHint()) return null;
  return refreshSession();
}

/** Phiên đang giữ trong bộ nhớ của tab, không refresh; `null` khi chưa có hoặc đã đăng xuất. */
export function peekSession(): AuthSession | null {
  return current;
}

export async function getAccessToken(): Promise<string | null> {
  return (await getSession())?.accessToken ?? null;
}

/** Complete the first login for an issued staff account. */
export async function completeFirstLogin(
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const token = await getAccessToken();
  if (!token) throw new AuthSessionError(401);
  const response = await post("/api/auth/change-password", {
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      "X-CSRF-TOKEN": await getCsrfToken(true),
    },
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  if (!response.ok) throw new AuthSessionError(response.status);
  clearSession();
}

/** Đăng xuất: huỷ phiên ở backend (bỏ qua lỗi) rồi xoá trạng thái trong tab. */
export async function signOut(): Promise<void> {
  try {
    await post("/api/auth/logout", {
      headers: { "X-CSRF-TOKEN": await loadCsrfToken() },
    });
  } catch {
    // Mất mạng hoặc phiên đã hết: vẫn xoá phiên phía trình duyệt.
  } finally {
    clearSession();
  }
}

/** Chỉ dùng trong test: đưa module về trạng thái chưa đăng nhập. */
export function resetAuthSessionForTest() {
  current = null;
  csrfToken = null;
  refreshing = null;
}
