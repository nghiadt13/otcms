import { describe, expect, it } from "vitest";
import type {
  RoomQueueEntry,
  TodayPatient,
  TodayServiceOrder,
} from "../types/doctorExam";
import {
  callingLabel,
  findCalledEntry,
  groupTodayPatients,
  queueOrder,
  reviewReadyOrder,
} from "./todayPatientGroups";

function row(
  visitId: string | null,
  patch: Partial<TodayPatient> = {},
): TodayPatient {
  return {
    appointmentId: null,
    visitId,
    patientProfileId: null,
    patientName: visitId ?? "Bệnh nhân",
    age: null,
    sex: null,
    patientCode: null,
    serviceName: "Khám bệnh",
    scheduledAt: null,
    queueNumber: null,
    source: "BOOKED",
    status: "WAITING_FOR_EXAMINATION",
    ...patch,
  };
}

function order(status: TodayServiceOrder["status"]): TodayServiceOrder {
  return {
    id: `order-${status}`,
    serviceName: "Dịch vụ cận lâm sàng",
    status,
    paymentStatus: "PAID",
  };
}

function entry(
  visitId: string,
  patch: Partial<RoomQueueEntry> = {},
): RoomQueueEntry {
  return {
    id: `entry-${visitId}`,
    visitId,
    queueNumber: 1,
    stage: "EXAM",
    status: "WAITING",
    sortOrder: 1,
    ...patch,
  };
}

const NO_ROOM = { reviewReady: new Map(), exam: new Map() };

describe("nhóm bệnh nhân hôm nay theo hàng phòng (R4-19)", () => {
  it("người đã có kết quả đang chờ đọc đứng nhóm đầu, theo thứ tự vào hàng đọc kết quả", () => {
    const rows = [
      row("v-a", { status: "AWAITING_CONCLUSION", queueNumber: 2 }),
      row("v-b", { status: "AWAITING_CONCLUSION", queueNumber: 3 }),
    ];
    const reviewReady = reviewReadyOrder([
      entry("v-b", { stage: "RESULT_REVIEW", sortOrder: 1 }),
      entry("v-a", { stage: "RESULT_REVIEW", sortOrder: 2 }),
    ]);

    const groups = groupTodayPatients(rows, {
      reviewReady,
      exam: new Map(),
    });

    expect(groups.REVIEW_READY.map((p) => p.visitId)).toEqual(["v-b", "v-a"]);
    expect(groups.OTHER).toEqual([]);
  });

  it("hàng đọc kết quả đã đang khám hoặc vắng không đưa người vào nhóm đầu", () => {
    const rows = [row("v-a", { status: "AWAITING_CONCLUSION", queueNumber: 2 })];
    const reviewReady = reviewReadyOrder([
      entry("v-a", { stage: "RESULT_REVIEW", status: "IN_EXAMINATION" }),
    ]);

    expect(reviewReady.has("v-a")).toBe(false);
    const groups = groupTodayPatients(rows, { reviewReady, exam: new Map() });
    expect(groups.REVIEW_READY).toEqual([]);
    expect(groups.OTHER.map((p) => p.visitId)).toEqual(["v-a"]);
  });

  it("chờ khám xếp theo thứ tự hàng khám, nên người quay lại được gọi trước dù số lớn hơn", () => {
    const rows = [
      row("v-1", { queueNumber: 3 }),
      row("v-2", { queueNumber: 4 }),
      row("v-3", { queueNumber: 5 }),
    ];
    const exam = queueOrder([
      entry("v-2", { sortOrder: 1 }),
      entry("v-1", { sortOrder: 2 }),
      entry("v-3", { sortOrder: 3 }),
    ]);

    const groups = groupTodayPatients(rows, { reviewReady: new Map(), exam });

    expect(groups.WAITING_EXAM.map((p) => p.visitId)).toEqual([
      "v-2",
      "v-1",
      "v-3",
    ]);
  });

  it("không có hàng khám thì chờ khám sắp theo số thứ tự", () => {
    const rows = [row("v-2", { queueNumber: 4 }), row("v-1", { queueNumber: 3 })];

    const groups = groupTodayPatients(rows, NO_ROOM);

    expect(groups.WAITING_EXAM.map((p) => p.visitId)).toEqual(["v-1", "v-2"]);
  });

  it("chỉ định còn ORDERED thì thuộc cận lâm sàng; hết chờ kết quả thì về các lượt khác", () => {
    const rows = [
      row("v-ct", {
        status: "AWAITING_CONCLUSION",
        queueNumber: 6,
        serviceOrders: [order("ORDERED")],
      }),
      row("v-done", {
        status: "AWAITING_CONCLUSION",
        queueNumber: 7,
        serviceOrders: [order("RESULTS_AVAILABLE")],
      }),
      row("v-cancel", {
        status: "AWAITING_CONCLUSION",
        queueNumber: 8,
        serviceOrders: [order("CANCELLED")],
      }),
    ];

    const groups = groupTodayPatients(rows, NO_ROOM);

    expect(groups.PARACLINICAL.map((p) => p.visitId)).toEqual(["v-ct"]);
    expect(groups.OTHER.map((p) => p.visitId)).toEqual(["v-done", "v-cancel"]);
  });

  it("các lượt khác giữ thứ tự cũ: đang khám lên đầu, rồi chưa đến, rồi đã xong", () => {
    const rows = [
      row("v-done", { status: "COMPLETED", queueNumber: 1 }),
      row(null, {
        status: "NOT_ARRIVED",
        patientName: "Hoàng Minh Tuấn",
        scheduledAt: "2026-11-29T09:00:00+07:00",
      }),
      row("v-in", { status: "IN_EXAMINATION", queueNumber: 2 }),
    ];

    const groups = groupTodayPatients(rows, NO_ROOM);

    expect(groups.OTHER.map((p) => p.visitId)).toEqual(["v-in", null, "v-done"]);
  });
});

describe("hàng phòng", () => {
  it("hàng đọc kết quả chỉ lấy người WAITING hoặc CALLED", () => {
    const reviewReady = reviewReadyOrder([
      entry("v-wait", { stage: "RESULT_REVIEW", status: "WAITING", sortOrder: 2 }),
      entry("v-called", { stage: "RESULT_REVIEW", status: "CALLED", sortOrder: 1 }),
      entry("v-absent", { stage: "RESULT_REVIEW", status: "ABSENT", sortOrder: 3 }),
    ]);

    expect([...reviewReady.keys()]).toEqual(["v-wait", "v-called"]);
  });

  it("người đang được gọi lấy từ hàng đọc kết quả hoặc hàng khám, không có thì null", () => {
    const review = [entry("v-a", { stage: "RESULT_REVIEW", status: "WAITING" })];
    const exam = [entry("v-b", { status: "CALLED", queueNumber: 5 })];

    expect(findCalledEntry(review, exam)?.visitId).toBe("v-b");
    expect(findCalledEntry(review, [])).toBeNull();
  });

  it("dòng đang gọi nêu số thứ tự và khu", () => {
    expect(
      callingLabel(
        entry("v-a", { stage: "RESULT_REVIEW", status: "CALLED", queueNumber: 2 }),
      ),
    ).toBe("Đang gọi: Số 2 – Đọc kết quả");
    expect(
      callingLabel(entry("v-b", { stage: "EXAM", status: "CALLED", queueNumber: 84 })),
    ).toBe("Đang gọi: Số 84 – Khám");
  });
});
