import { describe, expect, it } from "vitest";
import { isValidIdentityDocumentNumber } from "./identityDocumentFormat";
import { isValidPersonName } from "./personNameFormat";

describe("isValidPersonName", () => {
  it.each([
    "Lê Thiện Quang",
    "Nguyễn Văn A",
    "O'Neil",
    "Anne-Marie",
    "Trần B.",
  ])("chấp nhận %s", (name) => expect(isValidPersonName(name)).toBe(true));
  it.each([
    "",
    "A",
    "Le123",
    "Quang!!!",
    "!@#$%",
    "12345",
    "Le@Quang",
    "Le_Quang",
    "-Le",
    "Le<script>",
    "a".repeat(101),
  ])("từ chối %s", (name) => expect(isValidPersonName(name)).toBe(false));
});

describe("isValidIdentityDocumentNumber", () => {
  it.each([
    ["CCCD", "012345678901", true],
    ["CCCD", "12345678901", false],
    ["CCCD", "01234567890a", false],
    ["CCCD", "0123 4567 8901", false],
    ["PASSPORT", "B1234567", true],
    ["PERSONAL_ID", "ab12cd34", true],
    ["PASSPORT", "B12-34567", false],
    ["PASSPORT", "!!!!!!", false],
    ["PASSPORT", "B123", false],
  ])("%s %s → %s", (type, number, expected) =>
    expect(isValidIdentityDocumentNumber(type, number)).toBe(expected),
  );
});
