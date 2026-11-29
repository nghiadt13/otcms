import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetMockAccountState } from "@/features/my-account/api/myAccountMockStore";
vi.mock("@/features/my-account/api/myAccountApi", async () => {
  const store = await import("@/features/my-account/api/myAccountMockStore");
  return {
    getMyAccount: vi.fn(async () =>
      store.accountSnapshot(store.currentMockAccountState().account),
    ),
  };
});
import { MOCK_PATIENT_ACCOUNT } from "@/features/my-account/api/myAccountMockData";
import { resetPatientProfileMock } from "@/features/patient-profiles/api/patientProfileMockStore";
import { setMockSignedInKind } from "@/lib/session/mockSignedInKind";
import { PortalAreaFrame } from "./PortalAreaFrame";

let pathname = "/portal/appointments";
vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

beforeEach(() => {
  setMockSignedInKind("PATIENT");
  resetMockAccountState(MOCK_PATIENT_ACCOUNT);
  resetPatientProfileMock();
});

describe("PortalAreaFrame", () => {
  it("màn gốc của menu: giữ cột trái, nội dung nằm bên phải", async () => {
    pathname = "/portal/appointments";
    render(
      <PortalAreaFrame>
        <p>Nội dung lịch hẹn</p>
      </PortalAreaFrame>,
    );

    expect(await screen.findByText("Nam, 21/07/1992")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Lịch hẹn" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(
      screen.getByRole("link", { name: "Thông tin cá nhân" }),
    ).toHaveAttribute("href", "/portal/account");
    expect(screen.getByText("Nội dung lịch hẹn")).toBeInTheDocument();
  });

  it("Lượt khám hôm nay: giữ cột trái và chọn đúng mục", async () => {
    pathname = "/portal/visits";
    render(
      <PortalAreaFrame>
        <p>Nội dung lượt khám</p>
      </PortalAreaFrame>,
    );

    expect(await screen.findByText("Nam, 21/07/1992")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Lượt khám hôm nay" }),
    ).toHaveAttribute("aria-current", "page");
    expect(screen.getByText("Nội dung lượt khám")).toBeInTheDocument();
  });

  it("chi tiết một lượt khám: vẫn giữ cột trái, mục Lượt khám hôm nay sáng", async () => {
    pathname = "/portal/visits/visit-1";
    render(
      <PortalAreaFrame>
        <p>Tiến độ lượt khám</p>
      </PortalAreaFrame>,
    );

    expect(await screen.findByText("Nam, 21/07/1992")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Lượt khám hôm nay" }),
    ).toHaveAttribute("aria-current", "page");
  });

  it("Lịch sử thanh toán: giữ cột trái, mục Thanh toán sáng", async () => {
    pathname = "/portal/payments/history";
    render(
      <PortalAreaFrame>
        <p>Nội dung lịch sử thanh toán</p>
      </PortalAreaFrame>,
    );

    expect(await screen.findByText("Nam, 21/07/1992")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Thanh toán" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByText("Nội dung lịch sử thanh toán")).toBeInTheDocument();
  });

  it("chi tiết lịch hẹn (huỷ lịch): giữ cột trái, mục Lịch hẹn sáng", async () => {
    pathname = "/portal/appointments/appt-1";
    render(
      <PortalAreaFrame>
        <p>Chi tiết lịch hẹn</p>
      </PortalAreaFrame>,
    );

    expect(await screen.findByText("Nam, 21/07/1992")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Lịch hẹn" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("màn ngoài menu (đặt lịch): không vẽ cột trái", () => {
    pathname = "/portal/appointments/new";
    render(
      <PortalAreaFrame>
        <p>Form đặt lịch</p>
      </PortalAreaFrame>,
    );

    expect(screen.getByText("Form đặt lịch")).toBeInTheDocument();
    expect(
      screen.queryByRole("navigation", { name: "Các mục cá nhân" }),
    ).toBeNull();
  });

  it("màn đổi mật khẩu hiển thị và chọn đúng mục trong menu", () => {
    pathname = "/portal/account/password";
    render(<PortalAreaFrame>Nội dung đổi mật khẩu</PortalAreaFrame>);

    expect(screen.getByRole("link", { name: "Đổi mật khẩu" })).toHaveAttribute(
      "href",
      "/portal/account/password",
    );
    expect(screen.getByRole("link", { name: "Đổi mật khẩu" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(
      screen.getByRole("link", { name: "Thông tin cá nhân" }),
    ).not.toHaveAttribute("aria-current");
    expect(screen.queryByRole("link", { name: "Thông báo" })).toBeNull();
  });
});
