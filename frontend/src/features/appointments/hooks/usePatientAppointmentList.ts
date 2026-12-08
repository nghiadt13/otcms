"use client";

import { useCallback, useEffect, useState } from "react";
import { messageFromError } from "@/lib/messages/appMessages";
import { listMyAppointments } from "../api/patientAppointmentSource";
import type {
  AppointmentWhen,
  PatientAppointment,
} from "../types/patientAppointment";

/** Cỡ trang của danh sách lịch hẹn khu bệnh nhân. */
export const PATIENT_APPOINTMENT_PAGE_SIZE = 3;

interface ListState {
  items: PatientAppointment[];
  /** Trang đang hiển thị (0-based). */
  page: number;
  totalPages: number;
  status: "loading" | "ready" | "error";
  /** Câu lỗi khi tải trang hiện tại. */
  error: string | null;
}

const INITIAL_STATE: ListState = {
  items: [],
  page: 0,
  totalPages: 0,
  status: "loading",
  error: null,
};

/**
 * Danh sách lịch hẹn theo trang. Một phiên bản hook cho một bộ lọc: đổi tab hoặc người khám thì
 * màn đặt `key` lại và tải lại từ trang đầu.
 */
export function usePatientAppointmentList(
  when: AppointmentWhen,
  patientId?: string,
) {
  const [state, setState] = useState<ListState>(INITIAL_STATE);
  // Object request mới để effect tải lại kể cả khi thử lại cùng một trang.
  const [request, setRequest] = useState<{ page: number }>({ page: 0 });

  useEffect(() => {
    const controller = new AbortController();
    const { page } = request;
    listMyAppointments(
      { when, patientId, page, size: PATIENT_APPOINTMENT_PAGE_SIZE },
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

  const silentReload = useCallback(() => {
    setRequest({ page: state.page });
  }, [state.page]);

  useEffect(() => {
    const refreshOnFocus = () => {
      if (document.visibilityState === "visible") silentReload();
    };
    window.addEventListener("focus", refreshOnFocus);
    document.addEventListener("visibilitychange", refreshOnFocus);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") silentReload();
    }, 10_000);
    return () => {
      window.removeEventListener("focus", refreshOnFocus);
      document.removeEventListener("visibilitychange", refreshOnFocus);
      window.clearInterval(interval);
    };
  }, [silentReload]);

  return {
    items: state.items,
    loading: state.status === "loading",
    error: state.status === "error" ? state.error : null,
    page: state.page,
    totalPages: state.totalPages,
    setPage,
    reload,
  };
}
