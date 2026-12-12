"use client";

import { useCallback } from "react";
import { usePagedList } from "@/hooks/usePagedList";
import type { PageQuery } from "@/lib/api/pagination";
import {
  listRefunds,
  type RefundItem,
  type RefundMethod,
  type RefundTab,
} from "@/lib/api/refundsApi";

type RefundFilters = {
  status: RefundTab;
  method?: RefundMethod;
  /** YYYY-MM-DD: ngày bệnh nhân hẹn đến quầy nhận tiền. */
  pickupDate?: string;
};

/**
 * Danh sách hoàn tiền thủ công (GET /api/v1/admin/refunds), lọc theo trạng thái, cách nhận và ngày hẹn
 * nhận tiền. Đổi bộ lọc thì về trang đầu.
 */
export function useRefundList(initialStatus: RefundTab = "PENDING") {
  const fetchPage = useCallback(
    (query: RefundFilters & PageQuery, signal: AbortSignal) =>
      listRefunds(
        {
          status: query.status,
          method: query.method,
          pickupDate: query.pickupDate,
          page: query.page,
          size: query.size,
        },
        signal,
      ),
    [],
  );
  const list = usePagedList<RefundItem, RefundFilters>(fetchPage, {
    status: initialStatus,
  });
  const { setFilters } = list;

  const selectTab = useCallback(
    (status: RefundTab) => setFilters({ status }),
    [setFilters],
  );
  const selectMethod = useCallback(
    (method: RefundMethod | undefined) => setFilters({ method }),
    [setFilters],
  );
  const selectPickupDate = useCallback(
    (pickupDate: string | undefined) => setFilters({ pickupDate }),
    [setFilters],
  );

  return {
    tab: list.filters.status,
    selectTab,
    method: list.filters.method,
    selectMethod,
    pickupDate: list.filters.pickupDate,
    selectPickupDate,
    items: list.data?.items ?? [],
    totalItems: list.data?.totalItems ?? 0,
    totalPages: list.data?.totalPages ?? 1,
    page: list.page,
    setPage: list.setPage,
    loading: list.loading,
    error: list.error,
    reload: list.reload,
  };
}
