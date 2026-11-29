import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AuthSessionError,
  getAccessToken,
  getSession,
  resetAuthSessionForTest,
  signInWithPassword,
  signOut,
} from "./authSession";

// Chỉ giả `fetch` (ranh giới với backend); logic phiên, CSRF và refresh chạy thật.
const fetchMock = vi.fn();
let cleanupLocks: (() => void) | null = null;

function installFakeNavigatorLocks() {
  const queues = new Map<string, Promise<void>>();
  const requestedLockNames: string[] = [];

  const fakeLocks = {
    request: <T>(
      name: string,
      callback: (lock: Lock | null) => Promise<T> | T,
    ): Promise<T> => {
      requestedLockNames.push(name);
      const previous = queues.get(name) ?? Promise.resolve();
      let release!: () => void;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      queues.set(name, gate);

      return previous.then(async () => {
        try {
          return await callback({ name, mode: "exclusive" } as Lock);
        } finally {
          release();
        }
      });
    },
  };

  const originalDescriptor = Object.getOwnPropertyDescriptor(
    window.navigator,
    "locks",
  );
  Object.defineProperty(window.navigator, "locks", {
    configurable: true,
    value: fakeLocks,
  });

  cleanupLocks = () => {
    if (originalDescriptor) {
      Object.defineProperty(window.navigator, "locks", originalDescriptor);
    } else {
      delete (window.navigator as { locks?: unknown }).locks;
    }
  };

  return { requestedLockNames };
}

const tokenBody = (accessToken: string, expiresIn = 900) => ({
  accessToken,
  expiresIn,
  accountId: "acc-1",
  accountType: "PATIENT",
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function callsTo(path: string) {
  return fetchMock.mock.calls.filter(([url]) => String(url).endsWith(path));
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  resetAuthSessionForTest();
  window.localStorage.clear();
});

afterEach(() => {
  cleanupLocks?.();
  cleanupLocks = null;
  vi.unstubAllGlobals();
});

describe("signInWithPassword", () => {
  it("gửi username đến endpoint quản trị và giữ cờ đổi mật khẩu lần đầu", async () => {
    fetchMock.mockResolvedValueOnce(
      json({
        ...tokenBody("admin-jwt"),
        accountType: "ADMIN",
        mustChangePassword: true,
      }),
    );
    const session = await signInWithPassword(
      "administrator",
      " admin.new ",
      "initial-password",
    );
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/api\/auth\/staff\/administrator\/login$/);
    expect(JSON.parse(init.body)).toEqual({
      username: "admin.new",
      password: "initial-password",
    });
    expect(session.mustChangePassword).toBe(true);
  });
  it("gửi username của nhân viên qua endpoint nhân viên", async () => {
    fetchMock.mockResolvedValueOnce(
      json({ ...tokenBody("staff-jwt"), accountType: "RECEPTIONIST" }),
    );
    await signInWithPassword("staff", "reception.one", "password-123");
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/api\/auth\/staff\/login$/);
    expect(JSON.parse(init.body)).toEqual({
      username: "reception.one",
      password: "password-123",
    });
  });
  it("gửi rememberMe khi người dùng chọn, không gửi khi bỏ trống", async () => {
    fetchMock.mockResolvedValueOnce(json(tokenBody("jwt-r")));
    await signInWithPassword("patient", "an@x.com", "pw", false);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      email: "an@x.com",
      password: "pw",
      rememberMe: false,
    });
  });
  it("gọi cổng bệnh nhân kèm cookie và giữ access token trong bộ nhớ", async () => {
    fetchMock.mockResolvedValueOnce(json(tokenBody("jwt-1")));
    const session = await signInWithPassword("patient", " an@x.com ", "pw");

    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/api\/auth\/patient\/login$/);
    expect(init.credentials).toBe("include");
    expect(JSON.parse(init.body)).toEqual({
      email: "an@x.com",
      password: "pw",
    });
    expect(session.accessToken).toBe("jwt-1");
    expect(await getAccessToken()).toBe("jwt-1");
    expect(window.localStorage.getItem("otcms.auth.hasSession")).toBe("1");
    // Access token không bao giờ nằm trong bộ nhớ cục bộ.
    expect(JSON.stringify({ ...window.localStorage })).not.toContain("jwt-1");
  });

  it("401 ném AuthSessionError mang mã HTTP", async () => {
    fetchMock.mockResolvedValueOnce(json({}, 401));
    await expect(signInWithPassword("staff", "a@x.com", "bad")).rejects.toThrow(
      new AuthSessionError(401),
    );
  });

  it("lỗi mạng ném AuthSessionError(0)", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("network"));
    await expect(
      signInWithPassword("patient", "a@x.com", "pw"),
    ).rejects.toMatchObject({ status: 0 });
  });
});

describe("getSession", () => {
  it("khách chưa từng đăng nhập thì không gọi backend", async () => {
    expect(await getSession()).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("access token hết hạn thì refresh bằng CSRF, và nhiều lời gọi đồng thời chỉ refresh một lần", async () => {
    fetchMock.mockResolvedValueOnce(json(tokenBody("old", 1))); // login: hết hạn ngay (trong biên 30s)
    await signInWithPassword("patient", "a@x.com", "pw");
    fetchMock.mockImplementation(async (url: string) =>
      String(url).endsWith("/csrf")
        ? json({ csrfToken: "csrf-1" })
        : json(tokenBody("new")),
    );

    const [a, b] = await Promise.all([getAccessToken(), getAccessToken()]);

    expect(a).toBe("new");
    expect(b).toBe("new");
    expect(callsTo("/api/auth/refresh")).toHaveLength(1);
    expect(callsTo("/api/auth/refresh")[0][1].headers["X-CSRF-TOKEN"]).toBe(
      "csrf-1",
    );
  });

  it("refresh bị 401 thì xoá phiên và trả null", async () => {
    window.localStorage.setItem("otcms.auth.hasSession", "1");
    fetchMock.mockImplementation(async (url: string) =>
      String(url).endsWith("/csrf") ? json({ csrfToken: "c" }) : json({}, 401),
    );
    expect(await getSession()).toBeNull();
    expect(window.localStorage.getItem("otcms.auth.hasSession")).toBeNull();
    expect(await getSession()).toBeNull();
    expect(callsTo("/api/auth/refresh")).toHaveLength(1);
  });

  it("refresh bị 403 (CSRF lệch) thì lấy CSRF mới và thử lại đúng một lần", async () => {
    window.localStorage.setItem("otcms.auth.hasSession", "1");
    let refreshCalls = 0;
    fetchMock.mockImplementation(async (url: string) => {
      if (String(url).endsWith("/csrf")) return json({ csrfToken: "c" });
      refreshCalls += 1;
      return refreshCalls === 1 ? json({}, 403) : json(tokenBody("fresh"));
    });
    expect(await getAccessToken()).toBe("fresh");
    expect(callsTo("/api/auth/csrf")).toHaveLength(2);
    expect(refreshCalls).toBe(2);
  });

  it("hai tab refresh đồng thời được tuần tự hoá qua navigator.locks nên không bị 401", async () => {
    const { requestedLockNames } = installFakeNavigatorLocks();
    window.localStorage.setItem("otcms.auth.hasSession", "1");

    let sharedCookie = "rt-1";
    let currentValidToken = "rt-1";
    const consumedTokens = new Set<string>();
    let rotationCount = 0;
    let inFlightRefreshes = 0;
    let maxConcurrentRefreshes = 0;
    const refreshStatuses: number[] = [];

    fetchMock.mockImplementation(async (url: string) => {
      if (String(url).endsWith("/csrf")) {
        return json({ csrfToken: "csrf-1" });
      }
      const presentedCookie = sharedCookie;
      inFlightRefreshes += 1;
      maxConcurrentRefreshes = Math.max(
        maxConcurrentRefreshes,
        inFlightRefreshes,
      );
      await new Promise((resolve) => setTimeout(resolve, 10));
      inFlightRefreshes -= 1;

      if (
        consumedTokens.has(presentedCookie) ||
        presentedCookie !== currentValidToken
      ) {
        refreshStatuses.push(401);
        return json({}, 401);
      }

      consumedTokens.add(presentedCookie);
      rotationCount += 1;
      const nextRefreshToken = `rt-${rotationCount + 1}`;
      currentValidToken = nextRefreshToken;
      sharedCookie = nextRefreshToken;
      refreshStatuses.push(200);
      return json(tokenBody(`access-${rotationCount}`));
    });

    vi.resetModules();
    const tab1 = await import("./authSession");
    vi.resetModules();
    const tab2 = await import("./authSession");

    const [session1, session2] = await Promise.all([
      tab1.getSession(),
      tab2.getSession(),
    ]);

    expect(session1?.accessToken).toBe("access-1");
    expect(session2?.accessToken).toBe("access-2");
    expect(requestedLockNames).toEqual([
      "otcms-auth-refresh",
      "otcms-auth-refresh",
    ]);
    expect(refreshStatuses).toEqual([200, 200]);
    expect(refreshStatuses).not.toContain(401);
    expect(maxConcurrentRefreshes).toBe(1);
  });
});

describe("signOut", () => {
  it("huỷ phiên ở backend kèm CSRF rồi xoá trạng thái, kể cả khi backend lỗi", async () => {
    fetchMock.mockResolvedValueOnce(json(tokenBody("jwt-1")));
    await signInWithPassword("patient", "a@x.com", "pw");
    fetchMock.mockImplementation(async (url: string) =>
      String(url).endsWith("/csrf") ? json({ csrfToken: "c" }) : json({}, 500),
    );

    await signOut();

    expect(callsTo("/api/auth/logout")).toHaveLength(1);
    expect(window.localStorage.getItem("otcms.auth.hasSession")).toBeNull();
    expect(await getSession()).toBeNull();
  });
});
