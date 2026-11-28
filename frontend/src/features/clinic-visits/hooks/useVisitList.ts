"use client";

import { useCallback, useEffect, useState } from "react";
import { messageFromError } from "@/lib/messages/appMessages";
import { listVisits } from "../api/visitApi";
import type { VisitSummary, VisitWhen } from "../types/visitProgress";

/** Số lượt lấy trong một lần gọi API danh sách bệnh nhân. */
export const VISIT_PAGE_SIZE = 3;

interface ListState {
  items: VisitSummary[];
  page: number;
  totalPages: number;
  status: "loading" | "ready" | "error";
  error: string | null;
}

const INITIAL_STATE: ListState = {
  items: [],
  page: 0,
  totalPages: 0,
  status: "loading",
  error: null,
};

/** Danh sách lượt khám được tải từng trang từ backend; đổi tab/hồ sơ sẽ tạo lại hook từ trang đầu. */
export function useVisitList(when: VisitWhen, patientId?: string) {
  const [state, setState] = useState<ListState>(INITIAL_STATE);
  const [request, setRequest] = useState({ page: 0 });

  useEffect(() => {
    const controller = new AbortController();
    listVisits(
      { when, patientId, page: request.page, size: VISIT_PAGE_SIZE },
      controller.signal,
    )
      .then((result) => {
        if (controller.signal.aborted) return;
        setState({
          items: result.items,
          page: result.page,
          totalPages: result.totalPages,
          status: "ready",
          error: null,
        });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState((current) => ({
          ...current,
          status: "error",
          error: messageFromError(error),
        }));
      });
    return () => controller.abort();
  }, [when, patientId, request]);

  const setPage = useCallback(
    (page: number) => {
      if (state.status !== "ready" || page < 0 || page >= state.totalPages)
        return;
      setState({ ...INITIAL_STATE, page, status: "loading" });
      setRequest({ page });
    },
    [state.status, state.totalPages],
  );

  const reload = useCallback(() => {
    setState({ ...INITIAL_STATE, page: state.page });
    setRequest({ page: state.page });
  }, [state.page]);

  return {
    items: state.items,
    page: state.page,
    totalPages: state.totalPages,
    loading: state.status === "loading",
    error: state.status === "error" ? state.error : null,
    setPage,
    reload,
  };
}
