import { describe, expect, it } from "vitest";
import { formatClinicServicePrice } from "./formatClinicServicePrice";

describe("formatClinicServicePrice", () => {
  it("định dạng giá VND nguyên theo locale Việt Nam", () => {
    expect(formatClinicServicePrice(250000)).toBe("250.000 ₫");
  });

  it("giá thiếu hoặc không hợp lệ hiện lời mời liên hệ, không in 0 ₫", () => {
    expect(formatClinicServicePrice(null)).toBe("Liên hệ để biết giá");
    expect(formatClinicServicePrice(undefined)).toBe("Liên hệ để biết giá");
    expect(formatClinicServicePrice(Number.NaN)).toBe("Liên hệ để biết giá");
  });
});
