import { describe, expect, it } from "vitest";
import {
  followUpOffsetDate,
  isChangedPastFollowUpDate,
} from "./followUpDateRules";

describe("mốc ngày tái khám nhanh (C-02)", () => {
  it("cộng tháng kẹp về ngày cuối tháng đích, không tràn sang tháng sau", () => {
    expect(followUpOffsetDate("2026-11-30", { months: 3 })).toBe("2027-02-28");
    expect(followUpOffsetDate("2027-01-31", { months: 1 })).toBe("2027-02-28");
    expect(followUpOffsetDate("2028-01-31", { months: 1 })).toBe("2028-02-29");
  });

  it("cộng ngày và tháng trên lịch", () => {
    expect(followUpOffsetDate("2026-11-30", { days: 14 })).toBe("2026-12-14");
    expect(followUpOffsetDate("2026-11-30", { months: 4 })).toBe("2027-03-30");
  });
});

describe("ngày tái khám đã qua (C-03)", () => {
  const today = "2026-11-30";

  it("chặn ngày đã qua khi người dùng đổi sang ngày đó", () => {
    expect(isChangedPastFollowUpDate("2020-01-01", "", today)).toBe(true);
    expect(isChangedPastFollowUpDate("2026-11-29", "2026-10-01", today)).toBe(
      true,
    );
  });

  it("không chặn hôm nay, ngày tương lai, ngày trống hoặc ngày cũ giữ nguyên", () => {
    expect(isChangedPastFollowUpDate("2026-11-30", "", today)).toBe(false);
    expect(isChangedPastFollowUpDate("2027-03-01", "", today)).toBe(false);
    expect(isChangedPastFollowUpDate("", "2026-10-01", today)).toBe(false);
    expect(isChangedPastFollowUpDate("2026-10-01", "2026-10-01", today)).toBe(
      false,
    );
  });
});
