"use client";

import { listEligibleVisits } from "../api/myReviewApi";
import { useLoadedItems } from "./useLoadedItems";

const loadEligibleVisits = (
  query: { page: number; size: number },
  signal: AbortSignal,
) => listEligibleVisits(query, signal);

/** Lượt khám có thể đánh giá của tài khoản (BR-54). */
export function useEligibleVisits() {
  return useLoadedItems(loadEligibleVisits);
}
