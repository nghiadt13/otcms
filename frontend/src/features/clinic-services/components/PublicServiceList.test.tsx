import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { PublicService } from "../types/clinicService";
import { PublicServiceList } from "./PublicServiceList";

const services: PublicService[] = [
  {
    id: "service-1",
    name: "Khám chấn thương chỉnh hình",
    description: "Khám với bác sĩ chuyên khoa.",
    price: 250000,
    durationMinutes: 30,
    bufferMinutes: 10,
    onlineBookable: true,
    active: true,
  },
];

describe("PublicServiceList", () => {
  it("cả hàng liên kết đến chi tiết và hiển thị mô tả, thời lượng, giá từ API", () => {
    render(<PublicServiceList filtered={false} services={services} />);
    const link = screen.getByRole("link", {
      name: /Khám chấn thương chỉnh hình/,
    });
    expect(link).toHaveAttribute("href", "/services/service-1");
    expect(link).toHaveTextContent("Xem chi tiết");
    expect(link).toHaveTextContent("30 phút");
    expect(screen.getByText("250.000 ₫")).toBeInTheDocument();
  });

  it("áp dụng giới hạn 2 dòng cho mô tả dài và giữ nguyên nội dung", () => {
    const description = "Mô tả chi tiết dịch vụ. ".repeat(20).trim();
    const name = "Dịch vụ " + "TênRấtDài".repeat(18);
    render(
      <PublicServiceList
        filtered={false}
        services={[
          {
            ...services[0],
            name,
            description,
            price: 9999999999.99,
          },
        ]}
      />,
    );

    expect(screen.getByRole("heading", { name })).toHaveClass("wrap-anywhere");
    const preview = screen.getByText(description);
    expect(preview).toHaveClass("line-clamp-2");
    expect(preview.textContent).toBe(description);
    expect(screen.getByText("9.999.999.999,99 ₫")).toBeInTheDocument();
  });

  it("bỏ qua thời lượng không hợp lệ và mô tả trống", () => {
    render(
      <PublicServiceList
        filtered={false}
        services={[
          {
            ...services[0],
            description: null,
            durationMinutes: 0,
          },
        ]}
      />,
    );
    const link = screen.getByRole("link", { name: /Khám chấn thương/ });
    expect(link.querySelector("p")).toBeNull();
    expect(link).not.toHaveTextContent(/phút/);
  });

  it("giải thích danh sách trống khi có và khi chưa áp dụng bộ lọc", () => {
    const { rerender } = render(<PublicServiceList filtered services={[]} />);
    expect(screen.getByText("Chưa có dịch vụ phù hợp.")).toBeInTheDocument();
    expect(
      screen.getByText("Thử đổi từ khóa, chọn mức giá khác hoặc xóa bộ lọc."),
    ).toBeVisible();

    rerender(<PublicServiceList filtered={false} services={[]} />);
    expect(
      screen.getByText("Hiện chưa có dịch vụ nào trong danh mục."),
    ).toBeVisible();
  });
});
