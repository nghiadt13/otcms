import { describe, expect, it } from "vitest";
import {
  isValidHotline,
  isValidVietnamMobile,
  toDomesticPhone,
} from "./phoneFormat";

describe("isValidVietnamMobile", () => {
  it.each([
    "0912345678",
    "091 234 5678",
    "0912.345.678",
    "(091) 234-5678",
    "+84912345678",
    "+84 912 345 678",
    "84912345678",
    "0084912345678",
    "0356789012",
  ])("nhận %s", (value) => {
    expect(isValidVietnamMobile(value)).toBe(true);
  });

  it.each([
    "",
    "--------",
    "12345678",
    "1234567890",
    "0123456",
    "0112345678",
    "09123456789",
    "091234567",
    "abc0912345678",
    "0912 345 67a",
    "+1 912 345 6789",
    "+84(0)912-345-678",
    "0912!345678",
  ])("từ chối %s", (value) => {
    expect(isValidVietnamMobile(value)).toBe(false);
  });
});

describe("isValidHotline", () => {
  it.each([
    "0912345678",
    "0283 822 1234",
    "02838221234",
    "1900 1234",
    "18006868",
    "+84912345678",
  ])("nhận %s", (value) => {
    expect(isValidHotline(value)).toBe(true);
  });

  it.each([
    "----",
    "1234",
    "",
    "0000000000",
    "190012",
    "abc",
    "+1 800 555 1234",
  ])("từ chối %s", (value) => {
    expect(isValidHotline(value)).toBe(false);
  });
});

describe("toDomesticPhone", () => {
  it("quy về dạng 0xxxxxxxxx", () => {
    expect(toDomesticPhone("+84 912 345 678")).toBe("0912345678");
    expect(toDomesticPhone("84912345678")).toBe("0912345678");
  });
  it("null khi có ký tự lạ hoặc không có chữ số", () => {
    expect(toDomesticPhone("--------")).toBeNull();
    expect(toDomesticPhone("09x")).toBeNull();
  });
});
