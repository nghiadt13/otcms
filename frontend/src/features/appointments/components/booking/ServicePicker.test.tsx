import { expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ServicePicker } from "./ServicePicker";

it("hiện giá ở mọi hàng, chọn được qua tên và không mở phần mô tả", async () => {
  const props = {
    services: [
      {
        id: "a",
        name: "Khám A",
        price: 3000,
        bookingDetails: "Chi tiết khám A",
      },
      {
        id: "b",
        name: "Khám B",
        price: 5000,
        bookingDetails: "Chi tiết khám B",
      },
    ],
    loading: false,
    failed: false,
    onChange: vi.fn(),
    onRetry: vi.fn(),
    variant: "patient" as const,
    label: "Dịch vụ khám",
  };
  const { rerender } = render(<ServicePicker {...props} value={null} />);
  expect(screen.getByText("3.000 ₫")).toBeVisible();
  expect(screen.getByText("5.000 ₫")).toBeVisible();
  expect(screen.queryByText(/Chi tiết khám/)).not.toBeInTheDocument();

  const user = userEvent.setup();
  await user.click(screen.getByText("Khám A"));
  expect(props.onChange).toHaveBeenLastCalledWith("a");
  rerender(<ServicePicker {...props} value="a" />);
  expect(screen.getByRole("radio", { name: "Khám A" })).toBeChecked();
  expect(
    screen.getByRole("radio", { name: "Khám A" }),
  ).toHaveAccessibleDescription(/3\.000\s₫/);
  expect(screen.queryByText(/Chi tiết khám/)).not.toBeInTheDocument();

  await user.click(screen.getByRole("radio", { name: "Khám B" }));
  expect(props.onChange).toHaveBeenLastCalledWith("b");
  rerender(<ServicePicker {...props} value="b" />);
  expect(screen.getByRole("radio", { name: "Khám B" })).toBeChecked();
  expect(screen.queryByText(/Chi tiết khám/)).not.toBeInTheDocument();
});
