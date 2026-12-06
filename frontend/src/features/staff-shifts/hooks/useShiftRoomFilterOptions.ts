"use client";

import { useCallback, useEffect, useState } from "react";
import { messageFromError } from "@/lib/messages/appMessages";
import type { RoomType } from "@/lib/domain/clinicCategories";
import { listRoomOptions } from "../api/shiftApi";
import type { RoomOption } from "../types/shift";

type RoomQueryResult = {
  key: string;
  rooms: RoomOption[];
  error: string | null;
};

/** Tải danh sách phòng theo loại từ backend cho bộ lọc ca trực. */
export function useShiftRoomFilterOptions(
  category: RoomType | null,
  allRooms: RoomOption[],
) {
  const [retryToken, setRetryToken] = useState(0);
  const [result, setResult] = useState<RoomQueryResult | null>(null);
  const key = category ? `${category}:${retryToken}` : null;

  useEffect(() => {
    if (!category || !key) return;
    const controller = new AbortController();
    listRoomOptions(category, controller.signal)
      .then(({ items }) => {
        if (!controller.signal.aborted) {
          setResult({ key, rooms: items, error: null });
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setResult({ key, rooms: [], error: messageFromError(error) });
        }
      });
    return () => controller.abort();
  }, [category, key]);

  const retry = useCallback(() => setRetryToken((value) => value + 1), []);
  const currentResult = key && result?.key === key ? result : null;

  return {
    rooms: category ? (currentResult?.rooms ?? []) : allRooms,
    loading: Boolean(category && !currentResult),
    error: currentResult?.error ?? null,
    retry,
  };
}
