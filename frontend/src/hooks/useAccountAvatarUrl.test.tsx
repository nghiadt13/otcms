import { act, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ACCOUNT_AVATAR_CHANGED_EVENT,
  forgetAccountAvatarUrls,
} from "@/lib/auth/accountAvatarCache";
import { useAccountAvatarUrl } from "./useAccountAvatarUrl";

const fetchBlob = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", () => ({ fetchBlob }));

// `avatarUrl` của /me là đường dẫn cố định, không đổi theo ảnh: giữ nguyên object này qua các lần vẽ.
const ACCOUNT = { id: "acc-1", avatarUrl: "/api/v1/accounts/acc-1/avatar" };

function Harness() {
  const url = useAccountAvatarUrl(ACCOUNT);
  return <p data-testid="url">{url ?? "none"}</p>;
}

beforeEach(() => {
  forgetAccountAvatarUrls();
  fetchBlob.mockReset();
  let n = 0;
  URL.createObjectURL = vi.fn(() => `blob:avatar-${++n}`);
  URL.revokeObjectURL = vi.fn();
  fetchBlob.mockImplementation(async () => ({
    blob: new Blob(["x"]),
    fileName: "avatar",
  }));
});

describe("useAccountAvatarUrl", () => {
  it("tải ảnh khi mount", async () => {
    render(<Harness />);
    await waitFor(() =>
      expect(screen.getByTestId("url")).toHaveTextContent("blob:avatar-1"),
    );
  });

  it("tải lại ảnh mới khi nghe sự kiện đổi ảnh dù avatarUrl của /me không đổi", async () => {
    render(<Harness />);
    await waitFor(() =>
      expect(screen.getByTestId("url")).toHaveTextContent("blob:avatar-1"),
    );

    act(() => {
      forgetAccountAvatarUrls();
      window.dispatchEvent(new Event(ACCOUNT_AVATAR_CHANGED_EVENT));
    });

    await waitFor(() =>
      expect(screen.getByTestId("url")).toHaveTextContent("blob:avatar-2"),
    );
    expect(fetchBlob).toHaveBeenCalledTimes(2);
  });
});
