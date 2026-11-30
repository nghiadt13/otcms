import { Search } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { publicButtonClass } from "@/components/brand/publicButtonStyles";
import type { PublicServiceCategory } from "@/lib/routes/publicServices";
import { formatAppMessage } from "@/lib/messages/appMessages";
import { cn } from "@/lib/utils";
import {
  SERVICE_PRICE_RANGES,
  SERVICE_PRICE_SORT_OPTIONS,
  type ServiceListError,
  type ServiceListInput,
} from "../schema/serviceListQuery";

// Form tìm dịch vụ: GET tới /services nên hoạt động cả khi chưa có JavaScript.
export function PublicServiceSearchForm({
  input,
  error,
  className,
  category,
  resultCount,
}: {
  input: ServiceListInput;
  error: ServiceListError | null;
  className?: string;
  category?: PublicServiceCategory;
  resultCount?: number;
}) {
  const errorId = "service-search-error";
  const canClear = Boolean(
    input.q || input.price || input.sort || category || error,
  );
  return (
    <form
      action="/services"
      className={cn(
        "grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_19rem_12rem_auto]",
        className,
      )}
      method="get"
      role="search"
    >
      {category ? <input type="hidden" name="type" value={category} /> : null}
      <div className="grid min-w-0 gap-2">
        <Label className="text-base" htmlFor="service-search-q">
          Tên dịch vụ
        </Label>
        <Input
          aria-describedby={error ? errorId : undefined}
          aria-invalid={error?.field === "q" || undefined}
          className="h-12 text-base md:text-base"
          defaultValue={input.q}
          id="service-search-q"
          maxLength={100}
          name="q"
          placeholder="Ví dụ: X-quang, khớp gối"
        />
      </div>

      <div className="grid min-w-0 gap-2">
        <Label className="text-base" htmlFor="service-search-price">
          Mức giá
        </Label>
        <NativeSelect
          className="w-full [&_select]:h-12 [&_select]:text-base"
          defaultValue={input.price ?? ""}
          id="service-search-price"
          name="price"
        >
          <NativeSelectOption value="">Tất cả mức giá</NativeSelectOption>
          {SERVICE_PRICE_RANGES.map(({ value, label }) => (
            <NativeSelectOption key={value} value={value}>
              {label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>

      <div className="grid min-w-0 gap-2">
        <Label className="text-base" htmlFor="service-search-sort">
          Sắp xếp
        </Label>
        <NativeSelect
          className="w-full [&_select]:h-12 [&_select]:text-base"
          defaultValue={input.sort ?? ""}
          id="service-search-sort"
          name="sort"
        >
          <NativeSelectOption value="">Mặc định</NativeSelectOption>
          {SERVICE_PRICE_SORT_OPTIONS.map(({ value, label }) => (
            <NativeSelectOption key={value} value={value}>
              {label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>

      <Button
        className={publicButtonClass("primary") + " w-full"}
        type="submit"
      >
        <Search aria-hidden />
        Tìm dịch vụ
      </Button>

      {error ? (
        <p
          className="col-span-full text-base text-destructive"
          id={errorId}
          role="alert"
        >
          {formatAppMessage(error.code)}
        </p>
      ) : null}

      {resultCount !== undefined || canClear ? (
        <div className="col-span-full flex flex-wrap items-center justify-between gap-2">
          {resultCount !== undefined ? (
            <p className="text-sm text-muted-foreground tabular-nums">
              {resultCount.toLocaleString("vi-VN")} dịch vụ phù hợp
            </p>
          ) : null}
          {canClear ? (
            <Link
              className={publicButtonClass("secondary", "sm")}
              href="/services"
            >
              Xóa bộ lọc
            </Link>
          ) : null}
        </div>
      ) : null}
    </form>
  );
}
