import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ReceptionCounterBar } from "./ReceptionCounterBar";

const push = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

describe("ReceptionCounterBar", () => {
  it("chỉ hiển thị nhãn quầy theo ca (read-only), 1 dropdown chọn chế độ và điều hướng đúng theo chế độ", () => {
    window.localStorage.clear();
    push.mockClear();
    const onLaneFilterChange = vi.fn();
    const onCallNextIntake = vi.fn();

    render(
      <ReceptionCounterBar
        assignedCounterLabel="Quầy lễ tân 01"
        paidCount={2}
        unpaidCount={3}
        clinicalBillingCount={4}
        laneFilter="ALL"
        onLaneFilterChange={onLaneFilterChange}
        onCallNextIntake={onCallNextIntake}
      />,
    );

    expect(screen.getByText("Quầy lễ tân 01")).toBeInTheDocument();
    expect(screen.queryByLabelText("Chọn quầy làm việc")).not.toBeInTheDocument();

    // Chế độ mặc định Tiếp nhận (A -> B): gọi tiếp nhận
    fireEvent.click(screen.getByRole("button", { name: /Gọi lượt tiếp theo/i }));
    expect(onCallNextIntake).toHaveBeenCalledTimes(1);

    // Chuyển sang chế độ Thu phí chỉ định (C): điều hướng sang /reception/orders
    fireEvent.change(screen.getByLabelText("Chế độ quầy"), {
      target: { value: "BILLING" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Gọi lượt tiếp theo/i }));
    expect(push).toHaveBeenCalledWith("/reception/orders");

    // Bấm lọc Hàng A
    fireEvent.click(screen.getByRole("button", { name: /Hàng A · Đã thanh toán/i }));
    expect(onLaneFilterChange).toHaveBeenCalledWith("PAID");
  });
});
