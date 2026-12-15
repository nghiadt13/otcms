import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ClinicFaqPage } from "./ClinicFaqPage";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    back: vi.fn(),
    push: vi.fn(),
  }),
}));

vi.mock("@/components/brand/PublicBookAppointmentLink", () => ({
  PublicBookAppointmentLink: ({
    children,
    className,
  }: {
    children: React.ReactNode;
    className?: string;
  }) => (
    <button className={className} type="button">
      {children}
    </button>
  ),
}));

describe("ClinicFaqPage", () => {
  it("renders all 5 categories, hotline link, and terms cross-link", () => {
    render(<ClinicFaqPage />);

    expect(
      screen.getByRole("heading", { name: "Hỏi đáp & Hướng dẫn sử dụng" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Đặt lịch & đặt hộ" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Đổi/hủy lịch & hoàn tiền" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Thanh toán payOS" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Hồ sơ & kết quả" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Xử lý sự cố cơ bản" }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("link", { name: /Gọi 028 3822 1234/i }),
    ).toHaveAttribute("href", "tel:02838221234");
    expect(
      screen.getByRole("link", { name: "Điều khoản phòng khám" }),
    ).toHaveAttribute("href", "/dieu-khoan");
  });

  it("filters by category chip", () => {
    render(<ClinicFaqPage />);

    fireEvent.click(
      screen.getByRole("button", { name: /Xử lý sự cố cơ bản/i }),
    );

    expect(
      screen.getByRole("heading", { name: "Xử lý sự cố cơ bản" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Thanh toán payOS" }),
    ).not.toBeInTheDocument();
  });

  it("supports unaccented Vietnamese search and empty state reset", () => {
    render(<ClinicFaqPage />);

    const searchInput = screen.getByRole("searchbox", {
      name: "Tìm kiếm câu hỏi hoặc sự cố",
    });

    fireEvent.change(searchInput, { target: { value: "khong nhan duoc ma" } });
    expect(
      screen.getByRole("button", {
        name: /không nhận được mã OTP/i,
      }),
    ).toHaveAttribute("aria-expanded", "true");

    fireEvent.change(searchInput, { target: { value: "tu khoa khong ton tai xyz" } });
    expect(
      screen.getByText("Không tìm thấy câu hỏi phù hợp"),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Xem tất cả câu hỏi" }),
    );
    expect(
      screen.getByRole("heading", { name: "Đặt lịch & đặt hộ" }),
    ).toBeInTheDocument();
  });

  it("toggles accordion items when clicked", () => {
    render(<ClinicFaqPage />);

    const secondQuestion = screen.getByRole("button", {
      name: /đặt lịch khám hộ cho người thân/i,
    });
    expect(secondQuestion).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(secondQuestion);
    expect(secondQuestion).toHaveAttribute("aria-expanded", "true");

    fireEvent.click(secondQuestion);
    expect(secondQuestion).toHaveAttribute("aria-expanded", "false");
  });
});
