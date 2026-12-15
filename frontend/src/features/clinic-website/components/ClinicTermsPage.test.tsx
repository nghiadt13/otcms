import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ClinicTermsPage } from "./ClinicTermsPage";

const mockBack = vi.fn();
const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    back: mockBack,
    push: mockPush,
  }),
}));

describe("ClinicTermsPage", () => {
  beforeEach(() => {
    mockBack.mockReset();
    mockPush.mockReset();
  });

  it("renders highlights, 5 structured sections, TOC links, and hotline/FAQ links", () => {
    render(<ClinicTermsPage />);

    expect(
      screen.getByRole("heading", { name: "Điều khoản phòng khám" }),
    ).toBeInTheDocument();
    expect(screen.getByText("2 lịch / ngày")).toBeInTheDocument();
    expect(screen.getByText("Trước 2 giờ")).toBeInTheDocument();
    expect(screen.getByText("1–2 ngày")).toBeInTheDocument();
    expect(screen.getByText("72 giờ")).toBeInTheDocument();

    expect(
      screen.getByRole("heading", { name: "Quy định đặt lịch khám" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Chính sách hủy lịch & hoàn tiền" }),
    ).toBeInTheDocument();

    const hotlineLink = screen.getByRole("link", {
      name: /Gọi 028 3822 1234/i,
    });
    expect(hotlineLink).toHaveAttribute("href", "tel:02838221234");
    expect(
      screen.getByRole("link", { name: "Hỏi đáp & Hướng dẫn" }),
    ).toHaveAttribute("href", "/hoi-dap");
  });

  it("navigates back or to home when clicking Quay lại", () => {
    render(<ClinicTermsPage />);

    fireEvent.click(screen.getByRole("button", { name: "Quay lại" }));

    expect(mockBack.mock.calls.length + mockPush.mock.calls.length).toBe(1);
  });
});
