import { describe, expect, it } from "vitest";
import {
  parseServiceListQuery,
  SERVICE_SEARCH_MAX_LENGTH,
} from "./serviceListQuery";

describe("parseServiceListQuery", () => {
  it("không có tiêu chí thì không lọc và không lỗi", () => {
    expect(parseServiceListQuery({})).toEqual({
      input: { q: "" },
      query: {},
      error: null,
    });
  });

  it("cắt khoảng trắng của tên dịch vụ", () => {
    const parsed = parseServiceListQuery({ q: "  khớp gối " });
    expect(parsed.query).toEqual({ q: "khớp gối" });
    expect(parsed.error).toBeNull();
  });

  it("đọc các tiêu chí hợp lệ để hiển thị lại và áp dụng cùng nhau", () => {
    expect(
      parseServiceListQuery({
        q: " gối ",
        price: "under-300k",
        sort: "price-desc",
      }),
    ).toEqual({
      input: { q: " gối ", price: "under-300k", sort: "price-desc" },
      query: { q: "gối", price: "under-300k", sort: "price-desc" },
      error: null,
    });
  });

  it("bỏ mức giá lặp và kiểu sắp xếp không hỗ trợ, vẫn tìm kiếm theo tên", () => {
    expect(
      parseServiceListQuery({
        q: "gối",
        price: ["under-300k", "from-500k"],
        sort: "invalid",
      }),
    ).toEqual({
      input: { q: "gối" },
      query: { q: "gối" },
      error: null,
    });
  });

  it("tên dài hơn 100 ký tự là MSG-54 gắn vào ô q, không tạo truy vấn", () => {
    const q = "a".repeat(SERVICE_SEARCH_MAX_LENGTH + 1);
    const parsed = parseServiceListQuery({ q });
    expect(parsed.error).toEqual({ field: "q", code: "MSG-54" });
    expect(parsed.query).toEqual({});
    expect(parsed.input.q).toBe(q);
  });

  it("tham số q lặp lại là MSG-54 gắn vào ô q", () => {
    expect(parseServiceListQuery({ q: ["a", "b"] }).error).toEqual({
      field: "q",
      code: "MSG-54",
    });
  });
});
