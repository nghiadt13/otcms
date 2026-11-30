"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getOpenTimes as getMockOpenTimes } from "../api/bookingApi";
import { getOpenTimes as getLiveOpenTimes } from "../api/bookingLiveApi";
import type { OpenTimesResponse } from "../types/booking";

export interface OpenTimesState {
  data: OpenTimesResponse | null;
  /** `true` khi đã có tham số nhưng chưa có kết quả của đúng tham số đó. */
  loading: boolean;
  failed: boolean;
  reload: () => void;
}

type Request = { serviceId: string; patientId: string; from?: string };
type Result =
  | { request: Request; status: "ok"; data: OpenTimesResponse }
  | { request: Request; status: "failed"; error: unknown };

/**
 * Giờ trống theo dịch vụ và người khám. Đổi tham số → hủy request cũ và bỏ kết quả cũ, nên màn
 * không bao giờ hiện giờ của dịch vụ/người khác. Tải lại vô hiệu dữ liệu cũ ngay.
 * `onError` nhận lỗi thô (để khối quyết định MSG-29 bỏ chọn dịch vụ).
 */
export function useOpenTimes(
  serviceId: string | null,
  patientId: string | null,
  /** YYYY-MM-DD; bỏ trống thì BE dùng hôm nay. */
  from?: string,
  onError?: (error: unknown) => void,
  /** `true`: lấy từ backend thật (khu bệnh nhân). */
  live = false,
): OpenTimesState {
  const [result, setResult] = useState<Result | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const request = useMemo(
    () =>
      serviceId && patientId
        ? { serviceId, patientId, from, reloadToken, live }
        : null,
    [serviceId, patientId, from, reloadToken, live],
  );
  // Giữ callback mới nhất mà không chạy lại effect mỗi lần render.
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onErrorRef.current = onError;
  });

  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    (request.live ? getLiveOpenTimes : getMockOpenTimes)(
      {
        serviceId: request.serviceId,
        patientId: request.patientId,
        from: request.from,
      },
      controller.signal,
    )
      .then((data) => {
        if (controller.signal.aborted) return;
        setResult({ request, status: "ok", data });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setResult({ request, status: "failed", error });
      });
    return () => controller.abort();
  }, [request]);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);

  const current = result?.request === request ? result : null;
  useEffect(() => {
    if (current?.status === "failed") onErrorRef.current?.(current.error);
  }, [current]);

  return {
    data: current?.status === "ok" ? current.data : null,
    loading: request !== null && current === null,
    failed: current?.status === "failed",
    reload,
  };
}
