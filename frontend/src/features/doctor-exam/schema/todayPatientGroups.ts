import type { RoomQueueEntry, TodayPatient } from "../types/doctorExam";
import {
  byQueueNumber,
  sortTodayPatients,
} from "./todayPatientsModel";

// Bốn nhóm của "Bệnh nhân hôm nay" (DEFENSE-BUG-LIST mục 0.3, R4-19). Ba nhóm đầu theo UC32: người đã có
// kết quả và đang chờ đọc đứng trước, rồi đến người chờ khám mới. Nhóm cận lâm sàng chỉ xem. Các lượt còn
// lại giữ như trước trong "Các lượt khác".

export type TodayGroup =
  | "REVIEW_READY"
  | "WAITING_EXAM"
  | "PARACLINICAL"
  | "OTHER";

/** Thứ tự hiển thị các nhóm trên màn. */
export const TODAY_GROUP_ORDER: readonly TodayGroup[] = [
  "REVIEW_READY",
  "WAITING_EXAM",
  "PARACLINICAL",
  "OTHER",
];

export const TODAY_GROUP_LABELS: Record<TodayGroup, string> = {
  REVIEW_READY: "Đã có kết quả – chờ đọc",
  WAITING_EXAM: "Chờ khám",
  PARACLINICAL: "Đang làm cận lâm sàng",
  OTHER: "Các lượt khác",
};

export type TodayGroups = Record<TodayGroup, TodayPatient[]>;

/** visitId → sortOrder của lượt trong hàng phòng; số nhỏ được gọi trước. */
export type RoomOrder = ReadonlyMap<string, number>;

/**
 * Hàng đọc kết quả đang chờ gọi (WAITING hoặc CALLED) theo thứ tự hàng. Tập này cũng quyết định ai nằm
 * ở nhóm "Đã có kết quả – chờ đọc" (R4-19).
 */
export function reviewReadyOrder(entries: readonly RoomQueueEntry[]): RoomOrder {
  return new Map(
    entries
      .filter((entry) => entry.status === "WAITING" || entry.status === "CALLED")
      .map((entry): [string, number] => [entry.visitId, entry.sortOrder]),
  );
}

/** Thứ tự mọi lượt trong hàng khám, để nhóm "Chờ khám" xếp đúng thứ tự gọi (BR-28, người quay lại). */
export function queueOrder(entries: readonly RoomQueueEntry[]): RoomOrder {
  return new Map(
    entries.map((entry): [string, number] => [entry.visitId, entry.sortOrder]),
  );
}

/** Người đang được gọi (CALLED) ở hàng đọc kết quả hoặc hàng khám; null khi chưa ai được gọi. */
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

function groupOf(patient: TodayPatient, reviewReady: RoomOrder): TodayGroup {
  if (patient.visitId !== null && reviewReady.has(patient.visitId))
    return "REVIEW_READY";
  if (patient.status === "WAITING_FOR_EXAMINATION") return "WAITING_EXAM";
  if (patient.status === "AWAITING_CONCLUSION" && hasPendingOrder(patient))
    return "PARACLINICAL";
  return "OTHER";
}

/** Sắp theo thứ tự hàng; lượt không có trong hàng (hàng chưa tải, hoặc ngoài ca) xếp sau theo số thứ tự. */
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
 * Chia danh sách đã lọc thành bốn nhóm. `reviewReady` là hàng đọc kết quả đang chờ; `exam` là thứ tự hàng
 * khám, chỉ dùng để sắp nhóm "Chờ khám".
 */
export function groupTodayPatients(
  patients: readonly TodayPatient[],
  orders: { reviewReady: RoomOrder; exam: RoomOrder },
): TodayGroups {
  const groups: TodayGroups = {
    REVIEW_READY: [],
    WAITING_EXAM: [],
    PARACLINICAL: [],
    OTHER: [],
  };
  for (const patient of patients)
    groups[groupOf(patient, orders.reviewReady)].push(patient);
  groups.REVIEW_READY.sort(byRoomOrder(orders.reviewReady));
  groups.WAITING_EXAM.sort(byRoomOrder(orders.exam));
  groups.PARACLINICAL.sort(byQueueNumber);
  groups.OTHER = sortTodayPatients(groups.OTHER);
  return groups;
}
