import { describe, expect, it } from "vitest";
import { validateDoctorInterval } from "./doctorIntervalRules";

// "now" cố định; giờ địa phương được đổi sang ISO theo UTC+7 giống vietnamDateTime.
const NOW = Date.parse("2026-10-20T00:00:00Z");
const iso = (local: string) => new Date(`${local}:00+07:00`).toISOString();
const check = (start: string, end: string) =>
  validateDoctorInterval(start, end, iso(start), iso(end), NOW);

describe("validateDoctorInterval", () => {
  it("hợp lệ: bước 15 phút, 30 phút đến 12 giờ, ở tương lai", () => {
    expect(check("2026-10-21T08:00", "2026-10-21T12:00")).toBeNull();
    expect(check("2026-10-21T08:00", "2026-10-21T08:30")).toBeNull();
    expect(check("2026-10-21T08:00", "2026-10-21T20:00")).toBeNull();
  });

  it("từ chối quá khứ hoặc kết thúc không sau bắt đầu", () => {
    expect(check("2026-10-19T08:00", "2026-10-19T12:00")).toMatch(/tương lai/);
    expect(check("2026-10-21T12:00", "2026-10-21T08:00")).toMatch(/tương lai/);
  });

  it("từ chối giờ lệch bước 15 phút", () => {
    expect(check("2026-10-21T08:07", "2026-10-21T12:00")).toMatch(/15 phút/);
    expect(check("2026-10-21T08:00", "2026-10-21T12:01")).toMatch(/15 phút/);
  });

  it("từ chối ca quá ngắn, quá dài hoặc quá xa", () => {
    expect(check("2026-10-21T08:00", "2026-10-21T08:15")).toMatch(/30 phút/);
    expect(check("2026-10-21T08:00", "2026-10-22T08:00")).toMatch(/12 giờ/);
    expect(check("2027-11-30T08:00", "2027-11-30T12:00")).toMatch(/365/);
  });
});
