import { describe, expect, it } from "vitest";
import { validateAdministratorUsername } from "./administratorRules";

describe("validateAdministratorUsername", () => {
  it.each(["admin", "admin.test2026", "owner_01", " admin.moi "])(
    "chấp nhận %s",
    (value) => expect(validateAdministratorUsername(value)).toBeUndefined(),
  );

  it.each([
    "",
    "   ",
    "a",
    "abc",
    "Admin",
    "Nguyen Van A",
    "ad min",
    "a".repeat(31),
  ])("từ chối %j", (value) =>
    expect(validateAdministratorUsername(value)).toEqual(expect.any(String)),
  );
});
