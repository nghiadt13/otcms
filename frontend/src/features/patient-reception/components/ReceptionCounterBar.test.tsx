import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ReceptionCounterBar } from "./ReceptionCounterBar";

describe("ReceptionCounterBar", () => {
  it("hiển thị nhãn quầy theo ca (read-only), không còn dropdown chế độ 3 luồng và gọi lượt tiếp theo từ luồng gộp FIFO", () => {
    const onLaneFilterChange = vi.fn();
    const onCallNext = vi.fn();

    render(
      <ReceptionCounterBar
        assignedCounterLabel="Quầy lễ tân 01"
        unpaidCount={3}
        cashClinicalCount={2}
        walkInCount={1}
        checkedInCount={4}
        laneFilter="QUEUE"
        onLaneFilterChange={onLaneFilterChange}
        onCallNext={onCallNext}
      />,
    );

    expect(screen.getByText("Quầy lễ tân 01")).toBeInTheDocument();
    expect(screen.queryByLabelText("Chế độ quầy")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Luồng chờ quầy/i }),
    ).toHaveTextContent("6");

    fireEvent.click(
      screen.getByRole("button", { name: /Gọi lượt tiếp theo/i }),
    );
    expect(onCallNext).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /Đã tiếp nhận/i }));
    expect(onLaneFilterChange).toHaveBeenCalledWith("CHECKED_IN");
  });

  it("vô hiệu hóa nút Gọi lượt tiếp theo khi luồng gộp trống", () => {
    render(
      <ReceptionCounterBar
        assignedCounterLabel="Quầy lễ tân 01"
        unpaidCount={0}
        cashClinicalCount={0}
        walkInCount={0}
        checkedInCount={1}
        laneFilter="QUEUE"
        onLaneFilterChange={vi.fn()}
        onCallNext={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("button", { name: /Gọi lượt tiếp theo/i }),
    ).toBeDisabled();
  });
});
