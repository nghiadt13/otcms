"use client";

import { FileText } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { publicButtonClass } from "@/components/brand/publicButtonStyles";
import { PortalEmptyState } from "@/components/patient/PortalEmptyState";
import { PortalPageHeader } from "@/components/patient/PortalPageHeader";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLinkedProfiles } from "@/hooks/useLinkedProfiles";
import { PATIENT_ROUTES } from "@/lib/routes/patientRoutes";
import { useResultList } from "../hooks/useResultList";
import { ResultFilters } from "./ResultFilters";
import { ResultSummaryCards } from "./ResultSummaryCards";
import { ResultVisitList } from "./ResultVisitList";
import {
  timeRangeStartDate,
  type ResultTab,
  type ResultTimeRange,
} from "./resultVisitPresentation";

/**
 * Màn "Kết quả khám": số liệu đầu trang, rồi danh sách lượt khám lọc theo người khám (`?profileId=`,
 * lọc ở backend), khoảng thời gian và tab trạng thái.
 */
export function ResultListScreen({
  historyOnly = false,
}: {
  historyOnly?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const profileId = useSearchParams().get("profileId") || undefined;
  const linked = useLinkedProfiles();
  const [timeRange, setTimeRange] = useState<ResultTimeRange>("ALL");
  const [tab, setTab] = useState<ResultTab>("ALL");
  const { data, loading, error, reload, page, setPage } = useResultList(
    profileId,
    timeRangeStartDate(timeRange),
    historyOnly ? "COMPLETED" : tab === "ALL" ? undefined : tab,
  );

  const changeProfile = (next: string | undefined) =>
    router.replace(
      next ? `${pathname}?profileId=${encodeURIComponent(next)}` : pathname,
    );

  const counts = data?.counts ?? { total: 0, completed: 0, incomplete: 0 };
  const shown = data?.items ?? [];
  const tabLabel = (text: string, count: number) => `${text} (${count})`;

  const emptyList = (
    <PortalEmptyState
      action={
        <Link
          className={publicButtonClass("primary")}
          href={PATIENT_ROUTES.newAppointment}
        >
          Đặt lịch khám
        </Link>
      }
      icon={FileText}
      title={historyOnly ? "Chưa có lịch sử khám bệnh" : "Chưa có kết quả khám"}
    >
      {historyOnly
        ? "Lượt khám sẽ xuất hiện ở đây sau khi hoàn thành và có kết quả."
        : "Kết quả sẽ hiện ở đây khi bác sĩ kết luận lượt khám của bạn hoặc người thân."}
    </PortalEmptyState>
  );

  let body: ReactNode;
  if (linked.loading || loading) {
    body = <ListSkeleton />;
  } else if (linked.error) {
    body = <LoadError message={linked.error} onRetry={linked.reload} />;
  } else if (linked.profiles.length === 0) {
    // Chưa điền thông tin cá nhân: chưa có gì để xem, hiện như danh sách trống (chỉ đặt lịch mới bắt buộc).
    body = emptyList;
  } else if (error) {
    body = <LoadError message={error} onRetry={reload} />;
  } else if (
    !data ||
    counts.total === 0 ||
    (historyOnly && counts.completed === 0 && timeRange === "ALL")
  ) {
    body = emptyList;
  } else if (shown.length === 0) {
    body = (
      <PortalEmptyState>
        {historyOnly
          ? "Không có lượt khám đã hoàn thành trong khoảng thời gian đã chọn."
          : "Không có lượt khám nào khớp bộ lọc. Hãy đổi khoảng thời gian hoặc chọn tab khác."}
      </PortalEmptyState>
    );
  } else {
    body = <ResultVisitList items={shown} />;
  }

  const showContent =
    !linked.loading &&
    !linked.error &&
    linked.profiles.length > 0 &&
    !loading &&
    !error &&
    !!data &&
    counts.total > 0;

  return (
    <div className="min-w-0 space-y-6 sm:space-y-8">
      <PortalPageHeader
        title={historyOnly ? "Lịch sử khám bệnh" : "Kết quả khám"}
        description={
          historyOnly
            ? "Xem lại các lượt khám đã hoàn thành có kết quả của bạn và người thân."
            : "Theo dõi kết quả thăm khám và hồ sơ y tế của bạn và người thân."
        }
      />
      {showContent && !historyOnly ? (
        <ResultSummaryCards counts={counts} />
      ) : null}
      <section
        aria-labelledby="result-list-heading"
        className={
          showContent && !historyOnly ? "space-y-5 border-t pt-8" : "space-y-5"
        }
      >
        <div>
          <h2 className="text-xl font-semibold" id="result-list-heading">
            {historyOnly ? "Lượt khám đã hoàn thành" : "Danh sách hồ sơ khám"}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Chọn một lượt khám để xem kết luận và thông tin chi tiết.
          </p>
        </div>
        {!linked.loading && !linked.error && linked.profiles.length > 0 ? (
          <ResultFilters
            onProfileChange={changeProfile}
            onTimeRangeChange={(value) => {
              setTimeRange(value);
              setPage(0);
            }}
            profileId={profileId}
            profiles={linked.profiles}
            timeRange={timeRange}
          />
        ) : null}
        {showContent && !historyOnly ? (
          <Tabs
            onValueChange={(value) => {
              setTab(value as ResultTab);
              setPage(0);
            }}
            value={tab}
          >
            <TabsList className="grid w-full grid-cols-1 gap-1 p-1 group-data-horizontal/tabs:h-auto sm:grid-cols-3">
              <TabsTrigger
                className="min-h-11 whitespace-normal px-2 text-sm sm:text-base"
                value="ALL"
              >
                {tabLabel("Tất cả", counts.total)}
              </TabsTrigger>
              <TabsTrigger
                className="min-h-11 whitespace-normal px-2 text-sm sm:text-base"
                value="COMPLETED"
              >
                {tabLabel("Có kết quả", counts.completed)}
              </TabsTrigger>
              <TabsTrigger
                className="min-h-11 whitespace-normal px-2 text-sm sm:text-base"
                value="INCOMPLETE"
              >
                {tabLabel("Đang xử lý", counts.incomplete)}
              </TabsTrigger>
            </TabsList>
            <TabsContent className="mt-4" value={tab}>
              {body}
            </TabsContent>
          </Tabs>
        ) : (
          body
        )}
        {!loading && !error && data && data.totalPages > 1 ? (
          <nav
            aria-label={
              historyOnly
                ? "Phân trang lịch sử khám bệnh"
                : "Phân trang kết quả khám"
            }
            className="mt-6 flex items-center justify-between gap-3"
          >
            <button
              className={publicButtonClass("secondary")}
              disabled={page <= 0}
              onClick={() => setPage(page - 1)}
              type="button"
            >
              Trang trước
            </button>
            <span className="text-sm text-muted-foreground">
              Trang {page + 1}/{data.totalPages}
            </span>
            <button
              className={publicButtonClass("secondary")}
              disabled={page + 1 >= data.totalPages}
              onClick={() => setPage(page + 1)}
              type="button"
            >
              Trang sau
            </button>
          </nav>
        ) : null}
      </section>
    </div>
  );
}

function ListSkeleton() {
  return (
    <div aria-hidden className="space-y-4">
      {[0, 1].map((row) => (
        <div className="space-y-4 rounded-xl border bg-card p-5" key={row}>
          <div className="flex gap-4">
            <Skeleton className="h-20 w-16" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-6 w-3/5" />
              <Skeleton className="h-4 w-2/5" />
              <Skeleton className="h-4 w-1/3" />
            </div>
          </div>
          <Skeleton className="h-5 w-full" />
        </div>
      ))}
    </div>
  );
}

function LoadError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="space-y-4 rounded-lg border bg-card px-6 py-8 text-center"
    >
      <p className="text-base text-destructive">{message}</p>
      <Button
        variant="outline"
        className="h-12 px-5 text-base"
        onClick={onRetry}
      >
        Thử lại
      </Button>
    </div>
  );
}
