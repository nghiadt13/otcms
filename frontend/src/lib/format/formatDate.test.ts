import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime, formatTime } from "./formatDate";

describe("formatDate", () => {
  it("định dạng theo giờ Việt Nam", () => {
    expect(formatDate("2026-10-20")).toBe("20/10/2026");
    expect(formatTime("2026-10-20T01:30:00Z")).toBe("08:30");
    expect(formatDateTime("2026-10-20T01:30:00Z")).toBe("20/10/2026 08:30");
  });

  it("chuỗi hoặc Date không hợp lệ hiện — thay vì ném RangeError", () => {
    for (const bad of ["abc", "", "2026-13-45", new Date("x")]) {
      expect(formatDate(bad)).toBe("—");
      expect(formatTime(bad)).toBe("—");
      expect(formatDateTime(bad)).toBe("—");
    }
  });
});
