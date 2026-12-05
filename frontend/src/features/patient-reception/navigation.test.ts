import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isReceptionSectionAvailable,
  receptionHref,
  receptionNavigation,
  type ReceptionSection,
} from "./navigation";

// Các màn đã nối BE thật (tiếp nhận, lịch hẹn, hàng chờ, chỉ định CĐHA) phải mở được ở production
// không cần cờ demo; các màn còn dữ liệu giả thì bị khoá.
const LIVE_SECTIONS: ReceptionSection[] = [
  "",
  "patients",
  "care-links",
  "appointments",
  "queues",
  "visits",
  "orders",
  "payments",
  "payment-history",
  "refunds",
  "rooms",
  "services",
  "notifications",
  "account",
  "shift-requests",
];
const ALL_SECTIONS = receptionNavigation.map((item) => item.section);
const MOCK_SECTIONS = ALL_SECTIONS.filter(
  (section) => !LIVE_SECTIONS.includes(section),
);

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("receptionNavigation", () => {
  it("không có trang phiếu kết quả khám cho lễ tân", () => {
    expect(ALL_SECTIONS).not.toContain("results");
  });
  it("Chờ hoàn tiền nằm trong nhóm Thanh toán và mở tại /reception/refunds", () => {
    const item = receptionNavigation.find(
      (entry) => entry.section === "refunds",
    );
    expect(item).toMatchObject({
      title: "Chờ hoàn tiền",
      group: "Thanh toán",
    });
    expect(receptionHref("refunds")).toBe("/reception/refunds");
  });
});

describe("isReceptionSectionAvailable", () => {
  it("ngoài production mọi màn đều mở", () => {
    vi.stubEnv("NODE_ENV", "development");
    for (const section of ALL_SECTIONS)
      expect(isReceptionSectionAvailable(section)).toBe(true);
  });

  it("production không có cờ demo: chỉ các màn đã nối BE mở", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_RECEPTION_DEMO", "");
    for (const section of LIVE_SECTIONS)
      expect(isReceptionSectionAvailable(section)).toBe(true);
    for (const section of MOCK_SECTIONS)
      expect(isReceptionSectionAvailable(section)).toBe(false);
  });

  it("production có cờ demo: mở cả màn còn dữ liệu giả", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_RECEPTION_DEMO", "true");
    for (const section of ALL_SECTIONS)
      expect(isReceptionSectionAvailable(section)).toBe(true);
  });
});
