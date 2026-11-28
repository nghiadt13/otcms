"use client";

import { useCallback, useEffect, useState } from "react";
import type { PageResponse } from "@/lib/api/pagination";
import { messageFromError } from "@/lib/messages/appMessages";

const PAGE_SIZE = 3;

export interface LoadedItems<T> {
  items: T[];
  loading: boolean;
  error: string | null;
  page: number;
  totalPages: number;
  setPage: (page: number) => void;
  reload: () => void;
}

/** Tải danh sách đánh giá theo trang từ backend; `reload` thử lại đúng trang đang xem. */
export function useLoadedItems<T>(
  load: (
    query: { page: number; size: number },
    signal: AbortSignal,
  ) => Promise<PageResponse<T>>,
): LoadedItems<T> {
  const [state, setState] = useState<{
    items: T[];
    page: number;
    totalPages: number;
    loading: boolean;
    error: string | null;
  }>({ items: [], page: 0, totalPages: 0, loading: true, error: null });
  const [request, setRequest] = useState({ page: 0, attempt: 0 });

  useEffect(() => {
    const controller = new AbortController();
    load({ page: request.page, size: PAGE_SIZE }, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setState({
          items: result.items,
          page: result.page,
          totalPages: result.totalPages,
          loading: false,
          error: null,
        });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setState((current) => ({
          ...current,
          loading: false,
          error: messageFromError(err),
        }));
      });
    return () => controller.abort();
  }, [load, request]);

  const setPage = useCallback(
    (page: number) => {
      if (page < 0 || page >= state.totalPages || page === state.page) return;
      setState((current) => ({ ...current, loading: true, error: null }));
      setRequest((current) => ({ page, attempt: current.attempt + 1 }));
    },
    [state.page, state.totalPages],
  );

  const reload = useCallback(() => {
    setState((current) => ({ ...current, loading: true, error: null }));
    setRequest((current) => ({ ...current, attempt: current.attempt + 1 }));
  }, []);

  return { ...state, setPage, reload };
}
