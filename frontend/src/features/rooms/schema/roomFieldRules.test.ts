import { describe, expect, it } from "vitest";
import type { RoomServiceOption } from "../types/room";
import { keepServiceIdsOfCategory, validateRoomForm } from "./roomFieldRules";

const options: RoomServiceOption[] = [
  { id: "a", name: "Khám", category: "EXAMINATION" },
  { id: "b", name: "X-quang", category: "IMAGING" },
];

describe("validateRoomForm", () => {
  const empty = {
    name: "",
    type: "" as const,
    description: "",
    serviceIds: [],
  };

  it("tạo: tên, loại, dịch vụ trống đều báo MSG-62", () => {
    expect(validateRoomForm(empty, "create")).toEqual({
      name: "MSG-62",
      type: "MSG-62",
      serviceIds: "MSG-62",
    });
  });

  it("tên chỉ có khoảng trắng coi là trống", () => {
    expect(
      validateRoomForm(
        { ...empty, name: "   ", type: "IMAGING", serviceIds: ["b"] },
        "create",
      ),
    ).toEqual({ name: "MSG-62" });
  });

  it("tên sai định dạng mã phòng của BE báo NAME_FORMAT, tên hợp lệ qua", () => {
    const base = { ...empty, type: "IMAGING" as const, serviceIds: ["b"] };
    for (const name of [
      "P.101",
      "Phòng 1/2",
      "Phòng (A)",
      "#3",
      "-P1",
      "a".repeat(65),
    ])
      expect(validateRoomForm({ ...base, name }, "create")).toEqual({
        name: "NAME_FORMAT",
      });
    for (const name of [
      "Phòng X-quang 1",
      "P101",
      "Phòng  khám_2",
      "a".repeat(64),
    ])
      expect(validateRoomForm({ ...base, name }, "create")).toEqual({});
  });

  it("sửa: bỏ qua tên và loại, vẫn đòi ít nhất 1 dịch vụ", () => {
    expect(validateRoomForm(empty, "edit")).toEqual({ serviceIds: "MSG-62" });
    expect(validateRoomForm({ ...empty, serviceIds: ["a"] }, "edit")).toEqual(
      {},
    );
  });
});

describe("keepServiceIdsOfCategory", () => {
  it("bỏ id không thuộc loại mới", () => {
    expect(keepServiceIdsOfCategory(["a", "b"], options, "IMAGING")).toEqual([
      "b",
    ]);
    expect(keepServiceIdsOfCategory(["a", "b"], options, "LABORATORY")).toEqual(
      [],
    );
  });
});
