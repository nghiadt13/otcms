import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { PublicService } from "../types/clinicService";
import { PublicServiceDetail } from "./PublicServiceDetail";

vi.mock("@/lib/supabase/browser", () => ({
  getSupabaseBrowserClient: () => ({
    auth: { getSession: async () => ({ data: { session: null } }) },
  }),
}));

const service: PublicService = {
  id: "service-1",
  name: "Khám chấn thương chỉnh hình",
  description: "Khám với bác sĩ chuyên khoa.",
  price: 250000,
  durationMinutes: 30,
  bufferMinutes: 10,
  onlineBookable: true,
  active: true,
};

describe("PublicServiceDetail", () => {
  it("hiển thị giá và thời lượng từ backend, cho phép đặt dịch vụ online", () => {
    render(<PublicServiceDetail service={service} />);
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Khám chấn thương chỉnh hình",
      }),
    ).toBeVisible();
    const booking = within(
      screen.getByRole("region", { name: "Thông tin đặt lịch" }),
    );
    expect(booking.getByText("250.000 ₫")).toBeInTheDocument();
    expect(booking.getByText("Thời lượng dự kiến")).toBeInTheDocument();
    expect(booking.getByText("30 phút")).toBeInTheDocument();
    const link = booking.getByRole("link", { name: "Đặt lịch khám" });
    expect(link).toHaveAttribute("href", "/portal/appointments/new");
    expect(link).toHaveClass("w-full");
    expect(
      screen.getByRole("link", { name: "Tất cả dịch vụ" }),
    ).toHaveAttribute("href", "/services");
  });

  it("giữ nguyên mô tả nhiều đoạn, kể cả đoạn dài và xuống dòng", () => {
    const description =
      "Đoạn giới thiệu đầu tiên.\n\nĐoạn tiếp theo.\n" +
      "Nội dung từ danh mục. ".repeat(20);
    render(<PublicServiceDetail service={{ ...service, description }} />);
    const introduction = screen.getByRole("region", {
      name: "Giới thiệu dịch vụ",
    });
    const paragraph = introduction.querySelector("p");
    expect(paragraph).toHaveClass("whitespace-pre-line");
    expect(paragraph?.textContent).toBe(description);
  });

  it("hiện trạng thái thiếu mô tả và thời lượng", () => {
    render(
      <PublicServiceDetail
        service={{ ...service, description: null, durationMinutes: 0 }}
      />,
    );
    expect(
      screen.getByText("Chưa có mô tả cho dịch vụ này."),
    ).toBeInTheDocument();
    expect(screen.getByText("Đang cập nhật")).toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Lưu ý cho bệnh nhân" }),
    ).toBeNull();
  });

  it("hiển thị lưu ý từ API trong một mục riêng bên dưới mô tả", () => {
    const patientNote =
      "Mang theo kết quả khám trước.\nĐến trước giờ hẹn 15 phút.";
    render(<PublicServiceDetail service={{ ...service, patientNote }} />);
    const introduction = screen.getByRole("region", {
      name: "Giới thiệu dịch vụ",
    });
    const notes = screen.getByRole("region", { name: "Lưu ý cho bệnh nhân" });
    expect(
      introduction.compareDocumentPosition(notes) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(notes.querySelector("p")?.textContent).toBe(patientNote);
  });

  it("ẩn nút đặt lịch nếu dịch vụ không bật onlineBookable", () => {
    render(
      <PublicServiceDetail service={{ ...service, onlineBookable: false }} />,
    );
    expect(
      screen.getByRole("region", { name: "Thông tin đặt lịch" }),
    ).toHaveTextContent("250.000 ₫");
    expect(screen.queryByRole("link", { name: "Đặt lịch khám" })).toBeNull();
  });
});
