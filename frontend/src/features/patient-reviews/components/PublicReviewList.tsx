import { MessageSquareReply } from "lucide-react";
import Link from "next/link";
import { publicButtonClass } from "@/components/brand/publicButtonStyles";
import { formatDate } from "@/lib/format/formatDate";
import { formatDecimal1 } from "@/lib/format/formatNumber";
import type {
  PublicReview,
  PublicReviewPage,
  ReviewSummary,
} from "../types/publicReview";
import { ReviewStarRow } from "./ReviewRatingStars";

// Danh sách đánh giá công khai (UC60): bảng điểm trung bình bên trái (dính khi cuộn trên
// desktop), bên phải là từng đánh giá kèm ngày và phản hồi của phòng khám. Phân trang
// server-side bằng ?page= (1-based).
export function PublicReviewList({ page }: { page: PublicReviewPage }) {
  const { items, summary } = page;
  if (summary.count === 0) {
    return (
      <div className="mt-12 max-w-2xl rounded-2xl border bg-card p-8">
        <p className="text-lg font-semibold">Chưa có đánh giá nào.</p>
        <p className="mt-2 text-base leading-7 text-muted-foreground">
          Đánh giá sẽ hiện ở đây sau khi phòng khám duyệt.
        </p>
      </div>
    );
  }

  const hasNextPage = page.page + 1 < page.totalPages;
  return (
    <div className="mt-10 grid gap-6 lg:mt-12 lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-start lg:gap-10">
      <ReviewSummaryPanel summary={summary} />
      <div>
        <ul className="space-y-4 lg:space-y-5">
          {items.map((review) => (
            <li key={review.id}>
              <ReviewItem review={review} />
            </li>
          ))}
        </ul>

        {page.totalPages > 1 ? (
          <nav
            aria-label="Phân trang đánh giá"
            className="mt-8 flex items-center justify-between gap-3"
          >
            <Link
              aria-disabled={page.page <= 0}
              className={
                publicButtonClass("secondary") +
                (page.page <= 0 ? " pointer-events-none opacity-50" : "")
              }
              href={page.page > 0 ? `/reviews?page=${page.page}` : "/reviews"}
              tabIndex={page.page <= 0 ? -1 : undefined}
            >
              Trang trước
            </Link>
            <p className="text-sm text-muted-foreground tabular-nums">
              Trang {page.page + 1}/{page.totalPages}
            </p>
            <Link
              aria-disabled={!hasNextPage}
              className={
                publicButtonClass("secondary") +
                (!hasNextPage ? " pointer-events-none opacity-50" : "")
              }
              href={
                hasNextPage
                  ? `/reviews?page=${page.page + 2}`
                  : `/reviews?page=${page.page + 1}`
              }
              tabIndex={!hasNextPage ? -1 : undefined}
            >
              Trang sau
            </Link>
          </nav>
        ) : null}
      </div>
    </div>
  );
}

// Tổng hợp điểm: một con số lớn, hàng sao và số đánh giá đã duyệt. Nền teal thương hiệu
// (chữ trắng 5,5:1) để làm điểm neo của trang.
function ReviewSummaryPanel({ summary }: { summary: ReviewSummary }) {
  return (
    <aside className="rounded-2xl bg-brand p-6 text-white shadow-sm lg:sticky lg:top-28 lg:p-7">
      <p className="text-sm font-semibold text-white/90">Điểm trung bình</p>{" "}
      <p className="mt-2 flex items-baseline gap-1 tabular-nums">
        <span className="text-6xl font-semibold tracking-tight">
          {formatDecimal1(summary.average)}
        </span>
        <span className="text-xl font-medium text-white/90">/5</span>
      </p>{" "}
      <div className="mt-3">
        <ReviewStarRow filled={Math.round(summary.average)} large onDark />
      </div>{" "}
      <p className="mt-4 border-t border-white/25 pt-4 text-base leading-7 text-white/90">
        từ <span className="tabular-nums">{summary.count}</span> đánh giá đã
        duyệt
      </p>
    </aside>
  );
}

function ReviewItem({ review }: { review: PublicReview }) {
  return (
    <article className="rounded-2xl border bg-card p-6 shadow-sm lg:p-8">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex items-center gap-3">
          <ReviewStarRow filled={review.rating} />
          <span className="text-base font-semibold tabular-nums">
            {review.rating}/5
          </span>
        </div>
        <time
          className="text-sm text-muted-foreground tabular-nums"
          dateTime={review.createdAt}
        >
          {formatDate(review.createdAt)}
        </time>
      </header>
      {review.text ? (
        <p className="mt-5 max-w-[68ch] wrap-break-word text-lg leading-8 text-pretty">
          {review.text}
        </p>
      ) : (
        <p className="mt-5 text-base text-muted-foreground">
          Bệnh nhân chỉ chấm sao.
        </p>
      )}
      {review.clinicReply ? (
        <div className="mt-6 flex gap-3 border-t pt-6">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-muted text-brand-hover">
            <MessageSquareReply aria-hidden className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-brand-hover">
              Phản hồi từ phòng khám
            </p>
            <p className="mt-1 max-w-[68ch] wrap-break-word text-base leading-7 text-foreground/80">
              {review.clinicReply}
            </p>
          </div>
        </div>
      ) : null}
    </article>
  );
}
