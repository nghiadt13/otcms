import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { PublicServiceSearchForm } from "./PublicServiceSearchForm";
import { formatAppMessage } from "@/lib/messages/appMessages";
describe("PublicServiceSearchForm", () => {
  it("điền lại tiêu chí đang lọc và gửi GET tới /services", () => {
    render(<PublicServiceSearchForm error={null} input={{ q: "gối" }} />);
    expect(screen.getByRole("textbox", { name: "Tên dịch vụ" })).toHaveValue(
      "gối",
    );
    const form = screen.getByRole("search");
    expect(form).toHaveAttribute("action", "/services");
    expect(form).toHaveAttribute("method", "get");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("về mặc định khi mở danh mục và chỉ hiện nút xóa khi có tiêu chí", () => {
    render(
      <PublicServiceSearchForm
        error={null}
        input={{ q: "" }}
        resultCount={5}
      />,
    );
    expect(screen.getByRole("combobox", { name: "Mức giá" })).toHaveValue("");
    expect(screen.getByRole("combobox", { name: "Sắp xếp" })).toHaveValue("");
    expect(screen.getByText("5 dịch vụ phù hợp")).toBeVisible();
    expect(screen.queryByRole("link", { name: "Xóa bộ lọc" })).toBeNull();
  });

  it("gửi tên, mức giá, thứ tự và loại dịch vụ trong cùng form GET", async () => {
    const user = userEvent.setup();
    render(
      <PublicServiceSearchForm
        error={null}
        input={{ q: "gối", price: "under-300k" }}
        category="IMAGING"
        resultCount={0}
      />,
    );

    const price = screen.getByRole("combobox", { name: "Mức giá" });
    expect(price).toHaveValue("under-300k");
    await user.selectOptions(price, "300k-to-500k");
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Sắp xếp" }),
      "price-desc",
    );
    expect(
      Object.fromEntries(
        new FormData(screen.getByRole<HTMLFormElement>("search")),
      ),
    ).toEqual({
      type: "IMAGING",
      q: "gối",
      price: "300k-to-500k",
      sort: "price-desc",
    });
    expect(screen.getByText("0 dịch vụ phù hợp")).toBeVisible();
    expect(screen.getByRole("link", { name: "Xóa bộ lọc" })).toHaveAttribute(
      "href",
      "/services",
    );
  });

  it("tiêu chí sai hiện MSG-54 bằng chữ, đánh dấu ô tên", () => {
    render(
      <PublicServiceSearchForm
        error={{ field: "q", code: "MSG-54" }}
        input={{ q: "a".repeat(101) }}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      formatAppMessage("MSG-54"),
    );
    expect(
      screen.getByRole("textbox", { name: "Tên dịch vụ" }),
    ).toHaveAttribute("aria-invalid", "true");
  });
});
