import { describe, expect, it } from "vitest";
import {
  addDaysIso,
  addMonthsIso,
  isRealIsoDate,
  isValidBirthDate,
  minBirthDate,
} from "./dateRules";

describe("isRealIsoDate", () => {
  it.each(["2026-11-30", "2024-02-29", "1900-01-01"])("nhận %s", (v) => {
    expect(isRealIsoDate(v)).toBe(true);
  });
  it.each([
    "2026-02-31",
    "2026-13-01",
    "2025-02-29",
    "2026-00-10",
    "0000-01-01",
    "26-01-01",
    "2026/01/01",
    "",
  ])("từ chối %s", (v) => {
    expect(isRealIsoDate(v)).toBe(false);
  });
});

describe("addMonthsIso", () => {
  it("không tràn sang tháng sau", () => {
    expect(addMonthsIso("2026-11-30", 3)).toBe("2027-02-28");
    expect(addMonthsIso("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonthsIso("2023-11-30", 3)).toBe("2024-02-29");
  });
  it("cộng thường và lùi tháng", () => {
    expect(addMonthsIso("2026-11-15", 1)).toBe("2026-12-15");
    expect(addMonthsIso("2026-11-15", -12)).toBe("2025-11-15");
  });
});

describe("addDaysIso", () => {
  it("qua tháng và năm", () => {
    expect(addDaysIso("2026-12-25", 14)).toBe("2027-01-08");
  });
});

describe("isValidBirthDate", () => {
  const today = "2026-11-30";
  it("nhận ngày sinh hợp lý", () => {
    expect(isValidBirthDate("1990-05-20", today)).toBe(true);
    expect(isValidBirthDate(today, today)).toBe(true);
    expect(isValidBirthDate(minBirthDate(today), today)).toBe(true);
  });
  it("từ chối tương lai, quá 120 tuổi, ngày ảo", () => {
    expect(isValidBirthDate("2026-12-01", today)).toBe(false);
    expect(isValidBirthDate("2099-01-01", today)).toBe(false);
    expect(isValidBirthDate("1906-11-29", today)).toBe(false);
    expect(isValidBirthDate("0001-01-01", today)).toBe(false);
    expect(isValidBirthDate("2000-02-31", today)).toBe(false);
  });
});
