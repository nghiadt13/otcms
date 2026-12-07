import { render, screen, fireEvent } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { apiRequest } from "@/lib/api/client";
import { ReceptionProfile } from "./ReceptionProfile";

vi.mock("@/lib/api/client", () => ({ apiRequest: vi.fn() }));

beforeEach(() => vi.resetAllMocks());

it("hiển thị tên và liên hệ từ hồ sơ công việc", async () => {
  vi.mocked(apiRequest).mockResolvedValue({
    profile: { displayName: "Ngọc Anh", workContact: "ngocanh@example.com" },
  });
  render(<ReceptionProfile />);
  expect(await screen.findByText("Ngọc Anh")).toBeInTheDocument();
  expect(screen.getByText("ngocanh@example.com")).toBeInTheDocument();
});

it("hướng dẫn khi chưa có hồ sơ", async () => {
  vi.mocked(apiRequest).mockResolvedValue({ profile: null });
  render(<ReceptionProfile />);
  expect(
    await screen.findByText(/Chưa có hồ sơ công việc/),
  ).toBeInTheDocument();
});

it("cho phép thử lại khi tải thất bại", async () => {
  vi.mocked(apiRequest)
    .mockRejectedValueOnce(new Error())
    .mockResolvedValueOnce({
      profile: { displayName: "Ngọc Anh", workContact: null },
    });
  render(<ReceptionProfile />);
  fireEvent.click(await screen.findByRole("button", { name: "Thử lại" }));
  expect(await screen.findByText("Chưa cập nhật")).toBeInTheDocument();
});
