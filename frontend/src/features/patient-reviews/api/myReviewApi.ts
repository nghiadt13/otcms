import { apiRequest } from "@/lib/api/client";
import {
  toQueryString,
  type PageQuery,
  type PageResponse,
} from "@/lib/api/pagination";
import type {
  MyReview,
  ReviewableVisit,
  SubmitReviewRequest,
} from "../types/myReview";
export function listEligibleVisits(
  queryOrSignal: PageQuery | AbortSignal = {},
  signal?: AbortSignal,
): Promise<PageResponse<ReviewableVisit>> {
  const query = "aborted" in queryOrSignal ? {} : queryOrSignal;
  const requestSignal = "aborted" in queryOrSignal ? queryOrSignal : signal;
  return apiRequest<PageResponse<ReviewableVisit>>(
    `/api/v1/me/reviews/eligible-visits${toQueryString({
      page: query.page ?? 0,
      size: query.size ?? 3,
    })}`,
    { signal: requestSignal },
  );
}
export function listMyReviews(
  queryOrSignal: PageQuery | AbortSignal = {},
  signal?: AbortSignal,
): Promise<PageResponse<MyReview>> {
  const query = "aborted" in queryOrSignal ? {} : queryOrSignal;
  const requestSignal = "aborted" in queryOrSignal ? queryOrSignal : signal;
  return apiRequest<PageResponse<MyReview>>(
    `/api/v1/me/reviews${toQueryString({
      page: query.page ?? 0,
      size: query.size ?? 3,
    })}`,
    { signal: requestSignal },
  );
}
export function submitReview(
  request: SubmitReviewRequest,
  signal?: AbortSignal,
): Promise<MyReview> {
  return apiRequest("/api/v1/reviews", {
    method: "POST",
    body: JSON.stringify(request),
    signal,
  });
}
