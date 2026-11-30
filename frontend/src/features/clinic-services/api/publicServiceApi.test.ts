import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/apiError";
import type { PublicService } from "../types/clinicService";
import {
  getPublicService,
  listFeaturedServices,
  listPublicServices,
} from "./publicServiceApi";

const catalog: PublicService[] = [
  {
    id: "8b66b770-c448-4c2d-a474-4f5e35c12a01",
    name: "Khám chấn thương chỉnh hình",
    description: "Khám với bác sĩ chuyên khoa.",
    price: 250000,
    durationMinutes: 30,
    bufferMinutes: 10,
    onlineBookable: true,
    active: true,
  },
  {
    id: "8b66b770-c448-4c2d-a474-4f5e35c12a02",
    name: "Chụp X-quang khớp gối",
    description: null,
    price: 180000,
    durationMinutes: 15,
    bufferMinutes: 5,
    onlineBookable: true,
    active: true,
  },
  {
    id: "8b66b770-c448-4c2d-a474-4f5e35c12a03",
    name: "Xét nghiệm máu",
    description: "Lấy mẫu theo hướng dẫn.",
    price: 120000,
    durationMinutes: 10,
    bufferMinutes: 5,
    onlineBookable: true,
    active: true,
  },
];

function mockCatalog(items: PublicService[] = catalog) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({ items }),
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const priceCatalog = [
  { id: "at-500k", name: "Khám gối nâng cao", price: 500_000 },
  { id: "below-300k", name: "Khám gối cơ bản", price: 299_999.99 },
  { id: "at-300k", name: "Khám gối theo hẹn", price: 300_000 },
  { id: "below-500k", name: "Khám gối chuyên khoa", price: 499_999.99 },
  { id: "same-300k", name: "Khám vai", price: 300_000 },
  { id: "above-500k", name: "Chụp X-quang", price: 750_000 },
  { id: "zero", name: "Tư vấn", price: 0 },
].map((service) => ({ ...catalog[0], ...service }));

afterEach(() => vi.unstubAllGlobals());

describe("publicServiceApi", () => {
  it("đọc giá và thời lượng từ danh mục thật không cần đăng nhập", async () => {
    const fetchMock = mockCatalog();
    const result = await listPublicServices();

    expect(result.items).toEqual(catalog);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:8080/api/v1/clinic-services",
      expect.objectContaining({ cache: "no-store" }),
    );
    const requestOptions = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(new Headers(requestOptions.headers).has("Authorization")).toBe(
      false,
    );
  });

  it("lọc theo tên không phân biệt hoa thường và dấu", async () => {
    mockCatalog();
    const result = await listPublicServices({ q: "xet nghiem" });
    expect(result.items.map((service) => service.name)).toEqual([
      "Xét nghiệm máu",
    ]);

    const imaging = await listPublicServices({ q: "x-quang" });
    expect(imaging.items.map((service) => service.name)).toEqual([
      "Chụp X-quang khớp gối",
    ]);
  });

  it.each([
    ["under-300k", ["below-300k", "zero"]],
    ["300k-to-500k", ["at-300k", "below-500k", "same-300k"]],
    ["from-500k", ["at-500k", "above-500k"]],
  ] as const)(
    "lọc khoảng giá %s đúng tại các ranh giới",
    async (price, ids) => {
      mockCatalog(priceCatalog);
      const result = await listPublicServices({ price });
      expect(result.items.map((item) => item.id)).toEqual(ids);
    },
  );

  it("sắp xếp giá theo số ở cả hai chiều và giữ thứ tự gốc khi giá bằng nhau", async () => {
    mockCatalog(priceCatalog);

    const ascending = await listPublicServices({ sort: "price-asc" });
    expect(ascending.items.map((item) => item.id)).toEqual([
      "zero",
      "below-300k",
      "at-300k",
      "same-300k",
      "below-500k",
      "at-500k",
      "above-500k",
    ]);
    const descending = await listPublicServices({ sort: "price-desc" });
    expect(descending.items.map((item) => item.id)).toEqual([
      "above-500k",
      "at-500k",
      "below-500k",
      "at-300k",
      "same-300k",
      "below-300k",
      "zero",
    ]);
    expect((await listPublicServices()).items).toEqual(priceCatalog);
  });

  it("kết hợp tên, khoảng giá và thứ tự trên toàn bộ danh mục API", async () => {
    const fetchMock = mockCatalog(priceCatalog);
    const result = await listPublicServices({
      q: "  KHAM GOI ",
      price: "300k-to-500k",
      sort: "price-desc",
    });
    expect(result.items.map((item) => item.id)).toEqual([
      "below-500k",
      "at-300k",
    ]);
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      "http://localhost:8080/api/v1/clinic-services",
      expect.objectContaining({ cache: "no-store" }),
    );
  });

  it("từ chối truy vấn tên dài hơn giới hạn mà không gọi backend", async () => {
    const fetchMock = mockCatalog();
    await expect(
      listPublicServices({ q: "a".repeat(101) }),
    ).rejects.toMatchObject({
      status: 400,
      code: "MSG-54",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("lấy chi tiết từ danh mục và trả 404 khi không tìm thấy mã", async () => {
    mockCatalog();
    await expect(getPublicService(catalog[0].id)).resolves.toEqual(catalog[0]);
    await expect(getPublicService("missing-id")).rejects.toBeInstanceOf(
      ApiError,
    );
    await expect(getPublicService("missing-id")).rejects.toMatchObject({
      status: 404,
      code: "MSG-50",
    });
  });

  it("lấy đúng số dịch vụ nổi bật đầu tiên từ backend", async () => {
    mockCatalog();
    await expect(listFeaturedServices(1)).resolves.toEqual([catalog[0]]);
  });
});
