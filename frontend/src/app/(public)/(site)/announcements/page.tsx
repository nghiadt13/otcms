import type { Metadata } from "next";
import { PublicPageHeader } from "@/components/brand/PublicPageHeader";
import { publicContainerClass } from "@/components/brand/publicLayout";
import { readPageIndex } from "@/lib/api/readPageIndex";
import { listPublicAnnouncements } from "@/features/announcements/api/publicAnnouncementApi";
import { PublicAnnouncementList } from "@/features/announcements/components/PublicAnnouncementList";

export const metadata: Metadata = { title: "Thông báo | OTCMS" };

const ANNOUNCEMENTS_PAGE_SIZE = 10;

// UC75 Xem thông báo: chỉ thông báo dành cho khách (BR-61), mới nhất trước. Phân trang bằng
// `?page=` (đánh số từ 1).
export default async function AnnouncementsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { page } = await searchParams;
  const result = await listPublicAnnouncements({
    page: readPageIndex(page),
    size: ANNOUNCEMENTS_PAGE_SIZE,
  });
  return (
    <div className={`${publicContainerClass} py-16 lg:py-24`}>
      <PublicPageHeader
        description="Lịch nghỉ, thay đổi giờ khám và thông tin mới từ phòng khám."
        title="Thông báo"
      />
      <PublicAnnouncementList
        announcements={result.items}
        page={result.page}
        totalPages={result.totalPages}
      />
    </div>
  );
}
