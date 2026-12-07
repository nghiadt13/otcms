import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Input } from "./input";

describe("Input type=date", () => {
  it("hiển thị ngày theo định dạng dd/MM/yyyy bất kể locale trình duyệt", () => {
    render(
      <Input
        aria-label="Ngày"
        type="date"
        value="2026-12-08"
        onChange={() => {}}
      />,
    );

    expect(screen.getByLabelText("Ngày")).toHaveValue("2026-12-08");
    expect(screen.getByText("08/12/2026")).toBeInTheDocument();
  });

  it("hiển thị placeholder dd/mm/yyyy khi chưa chọn ngày", () => {
    render(
      <Input aria-label="Từ ngày" type="date" value="" onChange={() => {}} />,
    );

    expect(screen.getByText("dd/mm/yyyy")).toBeInTheDocument();
  });
});
