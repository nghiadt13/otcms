import type { Metadata } from "next";
import { publicServiceCategories } from "@/lib/routes/publicServices";
import { PublicPageHeader } from "@/components/brand/PublicPageHeader";
import { publicContainerClass } from "@/components/brand/publicLayout";
import { listPublicServices } from "@/features/clinic-services/api/publicServiceApi";
import { PublicServiceList } from "@/features/clinic-services/components/PublicServiceList";
import { PublicServiceSearchForm } from "@/features/clinic-services/components/PublicServiceSearchForm";
import { parseServiceListQuery } from "@/features/clinic-services/schema/serviceListQuery";

export const metadata: Metadata = { title: "Dịch vụ và bảng giá | OTCMS" };

// Tiêu chí đọc từ URL nên lọc vẫn chạy khi chưa có
// JavaScript. Tiêu chí sai (MSG-54) hiện ngay dưới form và không gọi danh mục.
export default async function ServicesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const category = publicServiceCategories.find(
    ({ type }) => type === params.type,
  );
  const { input, query, error } = parseServiceListQuery(params);
  const catalog = error ? null : (await listPublicServices(query)).items;
  const services = category
    ? catalog?.filter((service) => service.type === category.type)
    : catalog;

  return (
    <div className={`${publicContainerClass} py-8 sm:py-10 lg:py-12`}>
      <PublicPageHeader
        description="Giá công khai của các dịch vụ đang cung cấp tại phòng khám."
        title={category?.label ?? "Dịch vụ và bảng giá"}
      />
      <PublicServiceSearchForm
        key={JSON.stringify([
          category?.type,
          input.q,
          input.price,
          input.sort,
          error?.field,
        ])}
        className="mt-6"
        error={error}
        input={input}
        category={category?.type}
        resultCount={services?.length}
      />
      {services ? (
        <PublicServiceList
          filtered={Boolean(query.q || query.price || category)}
          services={services}
        />
      ) : null}
    </div>
  );
}
