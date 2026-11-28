"use client";

import { listMyReviews } from "../api/myReviewApi";
import { useLoadedItems } from "./useLoadedItems";

const loadMyReviews = (
  query: { page: number; size: number },
  signal: AbortSignal,
) => listMyReviews(query, signal);

/** Đánh giá đã gửi của tài khoản, kèm trạng thái duyệt và phản hồi. */
export function useMyReviews() {
  return useLoadedItems(loadMyReviews);
}
