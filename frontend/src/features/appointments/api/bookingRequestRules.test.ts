import { describe, expect, it } from "vitest";
import { validateOpenTimesRange } from "./bookingRequestRules";

describe("validateOpenTimesRange", () => {
  it("khoảng ngày hợp lệ thì không ném lỗi", () => {
    expect(() =>
      validateOpenTimesRange("2026-12-01", "2026-12-07", "2026-11-30"),
    ).not.toThrow();
  });

  it("ngày không tồn tại trên lịch bị từ chối dù đúng dạng yyyy-MM-dd", () => {
    expect(() =>
      validateOpenTimesRange("2026-02-31", "2026-12-07", "2026-01-01"),
    ).toThrow();
    expect(() =>
      validateOpenTimesRange("2026-12-01", "2026-13-01", "2026-11-30"),
    ).toThrow();
  });
});
