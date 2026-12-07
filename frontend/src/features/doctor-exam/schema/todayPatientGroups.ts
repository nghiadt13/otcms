import type { RoomQueueEntry, TodayPatient } from "../types/doctorExam";
import {
  byQueueNumber,
  sortTodayPatients,
} from "./todayPatientsModel";

// Bốn nhóm của "Bệnh nhân hôm nay" (DEFENSE-BUG-LIST mục 0.3, R4-19). Ba nhóm đầu theo UC32: người đã có
// kết quả và đang chờ đọc đứng trước, rồi đến người chờ khám mới. Nhóm cận lâm sàng chỉ xem. Các lượt còn
// lại giữ như trước trong "Các lượt khác".

export type TodayGroup = "WAITING_QUEUE" | "PARACLINICAL" | "OTHER";

/** Thứ tự hiển thị các nhóm trên màn. */
export const TODAY_GROUP_ORDER: readonly TodayGroup[] = [
  "WAITING_QUEUE",
  "PARACLINICAL",
  "OTHER",
];

export const TODAY_GROUP_LABELS: Record<TodayGroup, string> = {
  WAITING_QUEUE: "Hàng chờ khám & đọc kết quả",
  PARACLINICAL: "Đang làm cận lâm sàng",
  OTHER: "Các lượt khác",
};

export type TodayGroups = Record<TodayGroup, TodayPatient[]>;

/** visitId → thứ tự trong hàng gộp 1:1 của phòng; số nhỏ được gọi trước. */
export type RoomOrder = ReadonlyMap<string, number>;

/** Thứ tự gọi của hàng gộp 1:1 (CALLED / WAITING) trả từ BE; index giữ nguyên thứ tự xen kẽ 1:1. */
export function unifiedQueueOrder(
  entries: readonly RoomQueueEntry[],
): RoomOrder {
  const order = new Map<string, number>();
  let index = 0;
  for (const entry of entries) {
    if (entry.status !== "WAITING" && entry.status !== "CALLED") continue;
    if (!order.has(entry.visitId)) order.set(entry.visitId, index++);
  }
  return order;
}

/** Tập visitId đang chờ/được gọi ở lượt quay lại đọc kết quả (RESULT_REVIEW). */
export function reviewVisitIdSet(
  entries: readonly RoomQueueEntry[],
): ReadonlySet<string> {
  return new Set(
    entries
      .filter(
        (entry) =>
          entry.stage === "RESULT_REVIEW" &&
          (entry.status === "WAITING" || entry.status === "CALLED"),
      )
      .map((entry) => entry.visitId),
  );
}

/** Người đang được gọi (CALLED) trong hàng phòng; null khi chưa ai được gọi. */
export function findCalledEntry(
  ...lists: (readonly RoomQueueEntry[])[]
): RoomQueueEntry | null {
  return lists.flat().find((entry) => entry.status === "CALLED") ?? null;
}

/** Dòng "Đang gọi" trên màn: số thứ tự và khu (đọc kết quả hoặc khám). */
export function callingLabel(entry: RoomQueueEntry): string {
  const area = entry.stage === "RESULT_REVIEW" ? "Đọc kết quả" : "Khám";
  return `Đang gọi: Số ${entry.queueNumber ?? "—"} – ${area}`;
}

/** Chỉ định còn chờ kết quả: BE trả ORDERED cho tới khi có kết quả hoặc bị hủy. */
function hasPendingOrder(patient: TodayPatient): boolean {
  return (patient.serviceOrders ?? []).some(
    (order) => order.status === "ORDERED",
  );
}

function groupOf(
  patient: TodayPatient,
  unified: RoomOrder,
  reviewIds: ReadonlySet<string>,
): TodayGroup {
  if (
    patient.visitId !== null &&
    (reviewIds.has(patient.visitId) || unified.has(patient.visitId))
  ) {
    return "WAITING_QUEUE";
  }
  if (patient.status === "WAITING_FOR_EXAMINATION") return "WAITING_QUEUE";
  if (patient.status === "AWAITING_CONCLUSION" && hasPendingOrder(patient))
    return "PARACLINICAL";
  return "OTHER";
}

/** Sắp theo thứ tự hàng gộp 1:1; lượt không có trong hàng xếp sau theo số thứ tự. */
function byRoomOrder(order: RoomOrder) {
  return (a: TodayPatient, b: TodayPatient): number => {
    const x = order.get(a.visitId ?? "");
    const y = order.get(b.visitId ?? "");
    if (x === undefined && y === undefined) return byQueueNumber(a, b);
    if (x === undefined) return 1;
    if (y === undefined) return -1;
    return x - y;
  };
}

/**
 * Chia danh sách đã lọc thành 3 nhóm: 1 hàng chờ duy nhất (khám mới + đọc kết quả theo thứ tự 1:1),
 * đang làm cận lâm sàng, và các lượt khác.
 */
export function groupTodayPatients(
  patients: readonly TodayPatient[],
  unifiedEntries: readonly RoomQueueEntry[],
): TodayGroups {
  const unified = unifiedQueueOrder(unifiedEntries);
  const reviewIds = reviewVisitIdSet(unifiedEntries);
  const groups: TodayGroups = {
    WAITING_QUEUE: [],
    PARACLINICAL: [],
    OTHER: [],
  };
  for (const patient of patients)
    groups[groupOf(patient, unified, reviewIds)].push(patient);
  groups.WAITING_QUEUE.sort(byRoomOrder(unified));
  groups.PARACLINICAL.sort(byQueueNumber);
  groups.OTHER = sortTodayPatients(groups.OTHER);
  return groups;
}
