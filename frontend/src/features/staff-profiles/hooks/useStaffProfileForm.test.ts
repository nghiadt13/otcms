import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EMPTY_FORM_VALUES } from "../schema/staffProfileFormValues";
import { useStaffProfileForm } from "./useStaffProfileForm";

const image = (type: string, size: number) => {
  const file = new File(["x"], "anh", { type });
  Object.defineProperty(file, "size", { value: size });
  return file;
};

const filled = {
  ...EMPTY_FORM_VALUES,
  displayName: "Lê Tân",
  workContact: "0901 234 567",
};

describe("useStaffProfileForm ảnh đại diện", () => {
  it("ảnh sai bỏ file đang chọn và vẫn chặn lưu sau khi bấm Lưu", () => {
    const { result } = renderHook(() => useStaffProfileForm(filled));
    act(() => result.current.setPhoto(image("image/png", 1000)));
    expect(result.current.photo).not.toBeNull();

    act(() => result.current.setPhoto(image("image/png", 5 * 1024 * 1024)));
    expect(result.current.photo).toBeNull();
    expect(result.current.errors.photo).toBe("MSG-12");

    let ok = true;
    act(() => {
      ok = result.current.validate("RECEPTIONIST");
    });
    expect(ok).toBe(false);
    expect(result.current.errors.photo).toBe("MSG-12");
  });

  it("chọn lại ảnh hợp lệ thì gỡ lỗi và cho lưu", () => {
    const { result } = renderHook(() => useStaffProfileForm(filled));
    act(() => result.current.setPhoto(image("image/gif", 10)));
    act(() => result.current.setPhoto(image("image/webp", 10)));
    expect(result.current.errors.photo).toBeUndefined();
    let ok = false;
    act(() => {
      ok = result.current.validate("RECEPTIONIST");
    });
    expect(ok).toBe(true);
  });

  it("liên hệ cũ giữ nguyên khi sửa thì không bị bắt đổi định dạng", () => {
    const stored = { ...filled, workContact: "bs.quan@localhost" };
    const { result } = renderHook(() => useStaffProfileForm(stored));
    let ok = false;
    act(() => {
      ok = result.current.validate("RECEPTIONIST");
    });
    expect(ok).toBe(true);
  });
});
