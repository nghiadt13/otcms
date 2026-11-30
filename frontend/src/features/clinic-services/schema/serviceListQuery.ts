import type { MsgCode } from "@/lib/api/apiError";
import type {
  PublicServicePriceRange,
  PublicServiceQuery,
  PublicServiceSort,
} from "../types/clinicService";

/** Tên tìm kiếm tối đa 100 ký tự; dài hơn là tiêu chí sai (MSG-54). */
export const SERVICE_SEARCH_MAX_LENGTH = 100;

export const SERVICE_PRICE_RANGES = [
  { value: "under-300k", label: "Dưới 300.000 đ", min: 0, max: 300_000 },
  {
    value: "300k-to-500k",
    label: "Từ 300.000 đến dưới 500.000 đ",
    min: 300_000,
    max: 500_000,
  },
  {
    value: "from-500k",
    label: "Từ 500.000 đ trở lên",
    min: 500_000,
    max: Infinity,
  },
] as const satisfies readonly {
  value: PublicServicePriceRange;
  label: string;
  min: number;
  max: number;
}[];

export const SERVICE_PRICE_SORT_OPTIONS = [
  { value: "price-asc", label: "Giá thấp đến cao" },
  { value: "price-desc", label: "Giá cao đến thấp" },
] as const satisfies readonly { value: PublicServiceSort; label: string }[];

export type ServiceListError = { field: "q"; code: MsgCode };

export type ServiceListInput = { q: string } & Pick<
  PublicServiceQuery,
  "price" | "sort"
>;

export type ServiceListParse = {
  /** Giữ tên thô để điền lại form, kể cả khi sai. */
  input: ServiceListInput;
  /** Tiêu chí lọc danh mục, rỗng khi tên tìm kiếm không hợp lệ. */
  query: PublicServiceQuery;
  error: ServiceListError | null;
};

type RawParams = Record<string, string | string[] | undefined>;

// Một tham số q lặp (?q=a&q=b) hoặc không hợp lệ đều coi là sai tiêu chí.
const readSingle = (value: string | string[] | undefined): string | null =>
  value === undefined ? "" : typeof value === "string" ? value.trim() : null;

/** Giá và thứ tự ngoài danh sách lựa chọn quay về mặc định. */
export function parseServiceListQuery(params: RawParams): ServiceListParse {
  const price = SERVICE_PRICE_RANGES.find(
    ({ value }) => value === params.price,
  )?.value;
  const sort = SERVICE_PRICE_SORT_OPTIONS.find(
    ({ value }) => value === params.sort,
  )?.value;
  const priceQuery = { ...(price && { price }), ...(sort && { sort }) };
  const input = {
    q: typeof params.q === "string" ? params.q : "",
    ...priceQuery,
  };
  const invalid = (field: ServiceListError["field"]): ServiceListParse => ({
    input,
    query: {},
    error: { field, code: "MSG-54" },
  });

  const q = readSingle(params.q);
  if (q === null || q.length > SERVICE_SEARCH_MAX_LENGTH) return invalid("q");

  return {
    input,
    query: { ...(q && { q }), ...priceQuery },
    error: null,
  };
}
