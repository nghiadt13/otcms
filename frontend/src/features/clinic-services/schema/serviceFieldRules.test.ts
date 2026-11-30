import { expect, it } from "vitest";
import { validateIndicators, validateServiceBasics } from "./serviceFieldRules";
import { indicatorsToRequest } from "./serviceFormDraft";
const row = {
  name: " Hb ",
  unit: " g/dL ",
  refMale: { min: "13,5", max: "17" },
  refFemale: { min: "12", max: "15" },
};
it("requires a row and finite, strictly increasing reference ranges", () => {
  expect(validateIndicators([])).toHaveProperty("indicators", "MSG-66");
  expect(validateIndicators([row])).toEqual({});
  for (const min of ["17", "18", "Infinity", "", "1e999"]) {
    expect(
      Object.keys(validateIndicators([{ ...row, refMale: { min, max: "17" } }]))
        .length,
    ).toBeGreaterThan(0);
  }
});
it("sends nested decimal ranges with trimmed names and units", () => {
  expect(indicatorsToRequest([row])[0]).toEqual({
    name: "Hb",
    unit: "g/dL",
    refMale: { min: 13.5, max: 17 },
    refFemale: { min: 12, max: 15 },
  });
});

const basics = {
  name: "Khám xương",
  price: "250000",
  duration: "30",
  buffer: "5",
  description: "",
  patientNote: "",
};
it("chặn giá 0, giá lẻ, giá chữ, thời lượng/đệm vượt trần và tên toàn ký hiệu", () => {
  expect(validateServiceBasics(basics)).toEqual({});
  expect(validateServiceBasics({ ...basics, price: "0" })).toHaveProperty(
    "price",
  );
  for (const price of ["100.5", "1.000.000", "100,5", "abc", "", "-5"])
    expect(validateServiceBasics({ ...basics, price })).toHaveProperty("price");
  expect(
    validateServiceBasics({ ...basics, price: "99999999999" }),
  ).toHaveProperty("price");
  expect(validateServiceBasics({ ...basics, duration: "481" })).toHaveProperty(
    "duration",
  );
  expect(validateServiceBasics({ ...basics, duration: "480" })).toEqual({});
  expect(validateServiceBasics({ ...basics, duration: "0" })).toHaveProperty(
    "duration",
  );
  expect(validateServiceBasics({ ...basics, buffer: "121" })).toHaveProperty(
    "buffer",
  );
  expect(validateServiceBasics({ ...basics, buffer: "120" })).toEqual({});
  expect(validateServiceBasics({ ...basics, name: "!!" })).toHaveProperty(
    "name",
  );
  expect(
    validateServiceBasics({ ...basics, name: "a".repeat(161) }),
  ).toHaveProperty("name");
  expect(
    validateServiceBasics({ ...basics, description: "a".repeat(2001) }),
  ).toHaveProperty("description");
  expect(
    validateServiceBasics({ ...basics, patientNote: "a".repeat(1001) }),
  ).toHaveProperty("patientNote");
});
it("chỉ số: chặn tên trùng, tên/đơn vị quá dài và ngưỡng quá lớn", () => {
  expect(
    Object.keys(validateIndicators([row, { ...row, name: " hb " }])),
  ).toEqual(["indicators[1].name"]);
  expect(
    validateIndicators([{ ...row, name: "a".repeat(101) }]),
  ).toHaveProperty("indicators[0].name");
  expect(validateIndicators([{ ...row, unit: "a".repeat(21) }])).toHaveProperty(
    "indicators[0].unit",
  );
  expect(
    validateIndicators([{ ...row, refMale: { min: "0", max: "1e10" } }]),
  ).toHaveProperty("indicators[0].refMale.max");
  expect(
    validateIndicators([{ ...row, refMale: { min: "0", max: "99999999999" } }]),
  ).toHaveProperty("indicators[0].refMale.max");
});
