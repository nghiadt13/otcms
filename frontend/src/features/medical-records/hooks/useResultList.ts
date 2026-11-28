"use client";

import { useEffect } from "react";
import { usePagedList } from "@/hooks/usePagedList";
import type { PageQuery } from "@/lib/api/pagination";
import type { ResultCounts } from "../types/examinationResult";
import { listVisitResults } from "../api/examinationResultApi";
import type {
  ResultVisitListQuery,
  ResultVisitSummary,
} from "../types/examinationResult";

/**
 * Danh sách lượt khám của hồ sơ đang chọn (`undefined` = tất cả hồ sơ đã gắn).
 * Đổi hồ sơ thì về trang đầu và huỷ request cũ, nhờ `usePagedList`.
 */
export function useResultList(
  patientId: string | undefined,
  from: string | undefined,
  status: ResultVisitListQuery["status"],
) {
  const list = usePagedList<
    ResultVisitSummary,
    ResultVisitListQuery,
    { counts: ResultCounts }
  >(
    (query: ResultVisitListQuery & PageQuery, signal: AbortSignal) =>
      listVisitResults(query, signal),
    { patientId, from, status },
    5,
  );
  const { filters, setFilters } = list;

  // Đồng bộ với `?profileId=` trên URL (nguồn sự thật) mà không tải lại thừa.
  useEffect(() => {
    if (
      filters.patientId !== patientId ||
      filters.from !== from ||
      filters.status !== status
    )
      setFilters({ patientId, from, status });
  }, [
    filters.from,
    filters.patientId,
    filters.status,
    from,
    patientId,
    setFilters,
    status,
  ]);

  return list;
}
