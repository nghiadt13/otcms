"use client";

import { useCallback, useEffect, useState } from "react";
import { getDoctorExamApi } from "../api/doctorExamApi";
import { findCalledEntry } from "../schema/todayPatientGroups";
import type { RoomQueueEntry } from "../types/doctorExam";

// Hàng chờ của phòng bác sĩ đang trực (UC32): phòng hiện tại, hàng đọc kết quả và hàng khám mới hôm nay,
// cùng người đang được gọi. Tải lại cùng nhịp với danh sách hôm nay. Lỗi ở đây không chặn danh sách bệnh nhân.

/** Chu kỳ tự tải lại, cùng nhịp với danh sách "Bệnh nhân hôm nay". */
const ROOM_QUEUE_REFRESH_MS = 15_000;

export type RoomBoard = {
  /** Phòng đang trực; null khi ngoài ca hoặc ca chưa gắn phòng, khi đó không gọi được. */
  roomId: string | null;
  /** Hàng chờ gộp 1:1 (EXAM + RESULT_REVIEW) theo đúng thứ tự gọi từ BE. */
  entries: RoomQueueEntry[];
  /** Người đang được gọi (CALLED) trong phòng; null khi chưa ai được gọi. */
  calling: RoomQueueEntry | null;
};

const NO_ROOM: RoomBoard = {
  roomId: null,
  entries: [],
  calling: null,
};

async function loadRoomBoard(signal: AbortSignal): Promise<RoomBoard> {
  const api = getDoctorExamApi();
  const roomId = await api.getCurrentRoomId(signal);
  if (!roomId) return NO_ROOM;
  const entries = await api.listRoomQueue(roomId, undefined, signal);
  return {
    roomId,
    entries,
    calling: findCalledEntry(entries),
  };
}

/**
 * Hàng phòng của bác sĩ. Khi tải lại thì giữ dữ liệu cũ cho tới khi có kết quả mới (giống
 * `useTodayPatients`), nên màn không chớp.
 */
export function useDoctorRoomQueue() {
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState<{
    board?: RoomBoard;
    error?: unknown;
    settled: boolean;
  }>({ settled: false });

  useEffect(() => {
    const controller = new AbortController();
    loadRoomBoard(controller.signal).then(
      (board) => {
        if (!controller.signal.aborted) setResult({ board, settled: true });
      },
      (error: unknown) => {
        if (!controller.signal.aborted)
          setResult((cur) => ({ board: cur.board, error, settled: true }));
      },
    );
    return () => controller.abort();
  }, [reload]);

  useEffect(() => {
    const timer = window.setInterval(
      () => setReload((n) => n + 1),
      ROOM_QUEUE_REFRESH_MS,
    );
    return () => window.clearInterval(timer);
  }, []);

  const refresh = useCallback(() => setReload((n) => n + 1), []);

  /** Người vừa được gọi hiện ngay trên màn, không chờ lần tải lại tiếp theo. */
  const markCalled = useCallback(
    (entry: RoomQueueEntry) =>
      setResult((cur) =>
        cur.board
          ? { ...cur, board: { ...cur.board, calling: entry } }
          : cur,
      ),
    [],
  );

  /** Xóa trạng thái đang gọi ngay sau khi đánh dấu vắng để UI cập nhật tức thì. */
  const clearCalling = useCallback(
    () =>
      setResult((cur) =>
        cur.board
          ? { ...cur, board: { ...cur.board, calling: null } }
          : cur,
      ),
    [],
  );

  return {
    board: result.board,
    error: result.error,
    loading: !result.settled,
    refresh,
    markCalled,
    clearCalling,
  };
}
