import Link from "next/link";
import { notFound } from "next/navigation";
import { publicButtonClass } from "@/components/brand/publicButtonStyles";
import { publicContainerClass } from "@/components/brand/publicLayout";
import { PublicPageHeader } from "@/components/brand/PublicPageHeader";
import { listPublishedHealthArticles } from "@/features/clinic-website/api/websiteContentApi";
import { readPageIndex } from "@/lib/api/readPageIndex";
import { HomeHealthArticles } from "@/features/clinic-website/components/HomeHealthArticles";

export const metadata = { title: "Bài viết sức khỏe | OTCMS" };

export default async function ArticlesPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  // Cùng cách đọc `?page=` với trang Thông báo: sai định dạng thì về trang 1.
  const page = readPageIndex((await searchParams).page) + 1;

  const result = await listPublishedHealthArticles(page - 1);
  if (page > Math.max(1, result.totalPages)) notFound();

  if (!result.items.length) {
    return (
      <div className={`${publicContainerClass} py-16 lg:py-24`}>
        <PublicPageHeader
          description="Kiến thức chăm sóc sức khỏe và hướng dẫn điều trị từ đội ngũ bác sĩ."
          title="Thông tin sức khỏe"
        />
        <div className="mt-12 max-w-2xl rounded-2xl border bg-card p-8">
          <p className="text-lg font-semibold">
            Chưa có bài viết nào được đăng.
          </p>
          <p className="mt-2 text-base leading-7 text-muted-foreground">
            Các bài viết tư vấn sức khỏe mới sẽ được cập nhật tại đây.
          </p>
        </div>
      </div>
    );
  }

  return (
    <>
      <HomeHealthArticles articles={result.items} archive />
      {result.totalPages > 1 ? (
        <nav
          aria-label="Phân trang bài viết"
          className={`${publicContainerClass} mb-12 flex items-center justify-between gap-3`}
        >
          <Link
            aria-disabled={page <= 1}
            className={
              publicButtonClass("secondary") +
              (page <= 1 ? " pointer-events-none opacity-50" : "")
            }
            href={page > 1 ? `/bai-viet?page=${page - 1}` : "/bai-viet"}
            tabIndex={page <= 1 ? -1 : undefined}
          >
            Trang trước
          </Link>
          <p className="text-sm text-muted-foreground tabular-nums">
            Trang {page}/{result.totalPages}
          </p>
          <Link
            aria-disabled={page >= result.totalPages}
            className={
              publicButtonClass("secondary") +
              (page >= result.totalPages
                ? " pointer-events-none opacity-50"
                : "")
            }
            href={
              page < result.totalPages
                ? `/bai-viet?page=${page + 1}`
                : `/bai-viet?page=${page}`
            }
            tabIndex={page >= result.totalPages ? -1 : undefined}
          >
            Trang sau
          </Link>
        </nav>
      ) : null}
    </>
  );
}
