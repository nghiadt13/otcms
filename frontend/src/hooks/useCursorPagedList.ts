"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { messageFromError } from "@/lib/messages/appMessages";
import type { CursorPageQuery, CursorPageResponse } from "@/lib/api/pagination";

type CursorFetcher<T, F, M> = (
  query: F & CursorPageQuery,
  signal: AbortSignal,
) => Promise<CursorPageResponse<T, M>>;

/**
 * Trạng thái danh sách phân trang bằng cursor. Giữ ngăn xếp cursor đã đi qua để hỗ trợ
 * nút Trước/Sau mà không dùng OFFSET; đổi bộ lọc hoặc reload sẽ quay về trang đầu.
 */
export function useCursorPagedList<T, F extends object, M = object>(
  fetcher: CursorFetcher<T, F, M>,
  initialFilters: F,
  pageSize?: number,
) {
  const [filters, setFiltersState] = useState<F>(initialFilters);
  const [cursorStack, setCursorStack] = useState<(string | null)[]>([null]);
  const [page, setPage] = useState(0);
  const [data, setData] = useState<CursorPageResponse<T, M> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  const activeCursor = cursorStack[page] ?? null;

  useEffect(() => {
    const controller = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- bắt đầu tải là hệ quả của đổi bộ lọc/cursor
    setLoading(true);
    setError(null);
    fetcherRef
      .current(
        {
          ...filters,
          cursor: activeCursor ?? undefined,
          size: pageSize,
        } as F & CursorPageQuery,
        controller.signal,
      )
      .then((result) => {
        if (controller.signal.aborted) return;
        setData(result);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(messageFromError(err));
        setLoading(false);
      });
    return () => controller.abort();
  }, [filters, activeCursor, pageSize, reloadToken]);

  const setFilters = useCallback((next: Partial<F>) => {
    setFiltersState((current) => ({ ...current, ...next }));
    setCursorStack([null]);
    setPage(0);
  }, []);

  const reload = useCallback(() => {
    setCursorStack([null]);
    setPage(0);
    setReloadToken((n) => n + 1);
  }, []);

  const setPageOrNavigate = useCallback(
    (nextPage: number) => {
      if (nextPage < 0) return;
      if (nextPage < page) {
        setPage(nextPage);
        return;
      }
      if (nextPage === page + 1 && data?.hasMore && data.nextCursor) {
        setCursorStack((stack) => {
          const updated = stack.slice(0, page + 1);
          updated.push(data.nextCursor);
          return updated;
        });
        setPage(nextPage);
      }
    },
    [data, page],
  );

  const replaceItem = useCallback(
    (match: (item: T) => boolean, next: T) =>
      setData((current) =>
        current
          ? {
              ...current,
              items: current.items.map((item) => (match(item) ? next : item)),
            }
          : current,
      ),
    [],
  );

  return {
    data,
    loading,
    error,
    page,
    setPage: setPageOrNavigate,
    filters,
    setFilters,
    reload,
    replaceItem,
  };
}
