import { describe, expect, it } from "vitest";
import { directionsLockedByAdvice } from "./adviceDirectionRules";

describe("directionsLockedByAdvice", () => {
  it("khóa hướng điều trị của ô lời dặn có chữ, bỏ qua ô trống hoặc chỉ khoảng trắng", () => {
    expect(
      directionsLockedByAdvice({
        homeCareAdvice: "Chườm lạnh",
        rehabilitationAdvice: "  ",
      }),
    ).toEqual(["HOME_CARE"]);
    expect(
      directionsLockedByAdvice({
        homeCareAdvice: "Nghỉ",
        rehabilitationAdvice: "Tập gập gối",
      }),
    ).toEqual(["HOME_CARE", "PHYSICAL_THERAPY"]);
  });

  it("không khóa gì khi chưa có lời dặn", () => {
    expect(directionsLockedByAdvice(null)).toEqual([]);
    expect(directionsLockedByAdvice({ homeCareAdvice: null })).toEqual([]);
  });
});
