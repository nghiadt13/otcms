import type { PublicServiceCategory } from "@/lib/routes/publicServices";

/** Public projection of GET /api/v1/clinic-services. */
export type PublicService = {
  id: string;
  name: string;
  description: string | null;
  patientNote?: string | null;
  type?: PublicServiceCategory;
  /** Current clinic price as a decimal amount serialized as a JSON number. */
  price: number;
  durationMinutes: number;
  bufferMinutes: number;
  onlineBookable: boolean;
  active: boolean;
};

export type PublicServicePriceRange =
  "under-300k" | "300k-to-500k" | "from-500k";
export type PublicServiceSort = "price-asc" | "price-desc";

/** Tiêu chí áp dụng trên toàn bộ danh mục công khai sau khi lấy từ API. */
export type PublicServiceQuery = {
  q?: string;
  price?: PublicServicePriceRange;
  sort?: PublicServiceSort;
};
