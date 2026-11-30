import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { DisplayNameRow } from "./DisplayNameRow";

const update = vi.hoisted(() => vi.fn());
vi.mock("../api/myAccountProfileApi", () => ({ updateMyDisplayName: update }));
vi.mock("../hooks/useMyAccount", () => ({ emitMyAccountChanged: vi.fn() }));
vi.mock("@/lib/messages/notify", () => ({ notifySuccess: vi.fn() }));

beforeEach(() => update.mockReset());

async function edit(value: string) {
  const user = userEvent.setup();
  render(<DisplayNameRow displayName="Lê An" />);
  await user.click(screen.getByRole("button", { name: "Sửa tên hiển thị" }));
  const input = screen.getByLabelText("Tên hiển thị");
  await user.clear(input);
  await user.type(input, value);
  await user.click(screen.getByRole("button", { name: "Lưu" }));
}

it.each(["123", "@@@@", "Nguyen_01", "__"])(
  "không gửi tên hiển thị %s",
  async (value) => {
    await edit(value);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "chỉ gồm chữ cái",
    );
    expect(update).not.toHaveBeenCalled();
  },
);

it("gửi tên hợp lệ đã gọn khoảng trắng", async () => {
  update.mockResolvedValue({});
  await edit("  Nguyễn   Văn An ");
  await waitFor(() => expect(update).toHaveBeenCalledWith("Nguyễn Văn An"));
});
