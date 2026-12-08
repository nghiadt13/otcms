import { render, screen, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { ReceptionShell } from "./ReceptionShell";

const mocks = vi.hoisted(() => ({
  path: "/reception/payments",
  account: vi.fn(),
  apiRequest: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => mocks.path,
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("@/lib/auth/currentAccountApi", () => ({
  fetchCurrentAccount: mocks.account,
}));
vi.mock("@/lib/api/client", () => ({
  apiRequest: mocks.apiRequest,
}));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn() },
  Toaster: () => null,
}));

beforeEach(() => {
  mocks.path = "/reception/payments";
  mocks.account.mockResolvedValue({
    username: "reception.one",
    displayName: "Reception",
    avatarUrl: null,
  });
  mocks.apiRequest.mockImplementation((url: string) => {
    if (url === "/api/v1/reception/counter-claims") {
      return Promise.resolve({
        currentAccountId: "acc-1",
        assignedCounterLabel: "Quầy lễ tân 01",
        claims: [],
        onActiveShift: true,
      });
    }
    if (url === "/api/v1/me/notifications/unread-count") {
      return Promise.resolve({ unreadCount: 0 });
    }
    return Promise.resolve({});
  });
});

it("renders shell content without adding a demo banner", () => {
  mocks.path = "/reception/notifications";
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NEXT_PUBLIC_RECEPTION_DEMO", "true");
  try {
    render(
      <ReceptionShell>
        <p>Demo screen</p>
      </ReceptionShell>,
    );
    expect(screen.getByText("Demo screen")).toBeInTheDocument();
    expect(
      screen.queryByText(/Bản xem thử giao diện · dữ liệu mẫu/),
    ).not.toBeInTheDocument();
  } finally {
    vi.unstubAllEnvs();
  }
});

it("shows the signed-in account and no demo banner on a live screen", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NEXT_PUBLIC_RECEPTION_DEMO", "");
  try {
    render(
      <ReceptionShell>
        <p>Live screen</p>
      </ReceptionShell>,
    );
    expect(await screen.findByText("Reception")).toBeInTheDocument();
    expect(await screen.findByText("Live screen")).toBeInTheDocument();
    expect(screen.queryByText("thienquang")).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Bản xem thử giao diện · dữ liệu mẫu/),
    ).not.toBeInTheDocument();
  } finally {
    vi.unstubAllEnvs();
  }
});

it("blocks operational screens and shows off-shift notice when receptionist has no active shift", async () => {
  mocks.path = "/reception/patients";
  mocks.apiRequest.mockImplementation((url: string) => {
    if (url === "/api/v1/reception/counter-claims") {
      return Promise.resolve({
        currentAccountId: "acc-1",
        assignedCounterLabel: null,
        claims: [],
        onActiveShift: false,
      });
    }
    if (url === "/api/v1/me/notifications/unread-count") {
      return Promise.resolve({ unreadCount: 0 });
    }
    return Promise.resolve({});
  });
  render(
    <ReceptionShell>
      <p>Patient list</p>
    </ReceptionShell>,
  );
  expect(
    await screen.findByText("Bạn chưa có ca trực đang hoạt động"),
  ).toBeInTheDocument();
  expect(screen.queryByText("Patient list")).not.toBeInTheDocument();
  expect(
    within(
      screen.getByRole("region", { name: "Chưa trong ca trực" }),
    ).getByRole("link", { name: "Báo nghỉ / báo bận" }),
  ).toHaveAttribute("href", "/reception/shift-requests");
});

it("allows personal routes even when receptionist has no active shift", () => {
  mocks.path = "/reception/shift-requests";
  render(
    <ReceptionShell>
      <p>Shift requests screen</p>
    </ReceptionShell>,
  );
  expect(screen.getByText("Shift requests screen")).toBeInTheDocument();
});
