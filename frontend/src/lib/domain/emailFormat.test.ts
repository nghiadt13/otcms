import { describe, expect, it } from "vitest";
import { isValidEmail } from "./emailFormat";

describe("isValidEmail", () => {
  it.each([
    "nghia@gmail.com",
    "le.thien-quang@fpt.edu.vn",
    "a_b+tag@mail.example.org",
    "Quang123@Gmail.com",
  ])("chấp nhận %s", (email) => expect(isValidEmail(email)).toBe(true));

  it.each([
    "le thien quang @gmail.com",
    "le thien quang@gmail.com",
    "a b@gmail.com",
    "abc@gm ail.com",
    "!@#$%@gmail.com",
    "abc!@gmail.com",
    "abc#d@gmail.com",
    "a$b@gmail.com",
    "abc%@gmail.com",
    "a'b@gmail.com",
    "a*b@gmail.com",
    ".abc@gmail.com",
    "abc.@gmail.com",
    "a..b@gmail.com",
    "abc@.gmail.com",
    "abc@gmail..com",
    "abc@-gmail.com",
    "abc@gmail-.com",
    "abc@gmail.c",
    "abc@gmail.c0m",
    "abc@gmail",
    "abc@@gmail.com",
    "a@b@gmail.com",
    "@gmail.com",
    "abc@",
    "tiếng@gmail.com",
    `${"a".repeat(65)}@gmail.com`,
    "",
  ])("từ chối %s", (email) => expect(isValidEmail(email)).toBe(false));
});
