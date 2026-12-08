import type {
  Advice,
  AdviceInput,
  CancelCause,
  CatalogService,
  DoctorCapabilities,
  Examination,
  ExaminationInput,
  ImagingResult,
  LabResult,
  LabResultAssessment,
  OrderDraftItem,
  ParaclinicalOrder,
  PastVisit,
  PastVisitPage,
  Prescription,
  ResultSheet,
  AmendChanges,
  RoomCallResult,
  RoomQueueEntry,
  RoomQueueStage,
  TodayPatient,
  VisitContext,
} from "../types/doctorExam";
import { doctorLiveApi } from "./doctorExamLiveApi";

/** Tiền sử bệnh của bệnh nhân (UC12): 5 ô văn bản và phiên bản để chống ghi đè. */
export type MedicalHistory = {
  conditions: string;
  allergies: string;
  procedures: string;
  injuries: string;
  orthopedicHistory: string;
  version: number;
};

/** Lịch hẹn của bệnh nhân với bác sĩ này (UC24). */
export type PatientAppointment = {
  id: string;
  serviceName: string;
  startTime: string;
  status: string;
};

export type PatientAppointmentPage = {
  items: PatientAppointment[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
};

/**
 * Cổng duy nhất mà màn hình bác sĩ dùng để nói chuyện với dữ liệu. Có hai bản:
 *  - live: `apiRequest` tới BE `product` (hợp đồng lấy từ source, xem plans/reports);
 *  - demo: dữ liệu trong bộ nhớ để xem giao diện/chạy thử khi BE còn thiếu.
 * Hàm nào BE chưa có thì bản live ném lỗi và `capabilities` báo false để màn khóa nút.
 */
export interface DoctorExamApi {
  capabilities: DoctorCapabilities;
  listTodayPatients(signal?: AbortSignal): Promise<TodayPatient[]>;
  /** Phòng bác sĩ đang trực lúc này; null khi ngoài ca hoặc ca chưa gắn phòng (UC32). */
  getCurrentRoomId(signal?: AbortSignal): Promise<string | null>;
  /** Hàng của phòng hôm nay; bỏ trống stage để lấy hàng gộp 1:1 (EXAM + RESULT_REVIEW). */
  listRoomQueue(
    roomId: string,
    stage?: RoomQueueStage,
    signal?: AbortSignal,
  ): Promise<RoomQueueEntry[]>;
  /** Gọi người đứng đầu hàng gộp 1:1 của phòng (hoặc theo stage nếu chỉ định). */
  callNextPatient(
    roomId: string,
    stage?: RoomQueueStage,
  ): Promise<RoomCallResult>;
  /** Đánh dấu người đang được gọi (CALLED) là vắng mặt (ABSENT). */
  markQueueEntryAbsent?(entryId: string): Promise<RoomCallResult>;
  getVisitContext(visitId: string, signal?: AbortSignal): Promise<VisitContext>;
  /** Bác sĩ bắt đầu khám: hẹn đặt trước → IN_PROGRESS, vãng lai → bước chăm sóc. */
  startExamination(context: VisitContext): Promise<void>;
  /**
   * Bác sĩ kết thúc lượt: lịch hẹn đóng qua trạng thái COMPLETED, walk-in qua lệnh completion. BE từ chối
   * (VISIT_COMPLETION_NOT_ALLOWED, MSG-42) khi phần khám chưa đủ bằng chứng hoàn tất.
   */
  finishVisit(context: VisitContext): Promise<void>;
  getExamination(visitId: string, signal?: AbortSignal): Promise<Examination>;
  saveExamination(
    visitId: string,
    input: ExaminationInput,
    mode: "draft" | "complete",
  ): Promise<Examination>;
  getAdvice(visitId: string, signal?: AbortSignal): Promise<Advice | null>;
  saveAdvice(visitId: string, input: AdviceInput): Promise<Advice>;
  listCatalog(signal?: AbortSignal): Promise<CatalogService[]>;
  listOrders(
    visitId: string,
    signal?: AbortSignal,
  ): Promise<ParaclinicalOrder[]>;
  submitOrders(
    visitId: string,
    items: OrderDraftItem[],
    catalog: CatalogService[],
    idempotencyKey: string,
    patientConsentConfirmed: boolean,
  ): Promise<ParaclinicalOrder[]>;
  cancelOrder(
    order: ParaclinicalOrder,
    cause: CancelCause,
    reason: string,
  ): Promise<void>;
  saveFindings(
    order: ParaclinicalOrder,
    content: string,
  ): Promise<ImagingResult>;
  completeFindings(
    order: ParaclinicalOrder,
    content: string,
    report: File | null,
  ): Promise<ImagingResult>;
  listLabResults(visitId: string, signal?: AbortSignal): Promise<LabResult[]>;
  assessLabResult(
    visitId: string,
    orderId: string,
    assessment: string,
  ): Promise<LabResultAssessment>;
  getPrescription(
    visitId: string,
    signal?: AbortSignal,
  ): Promise<Prescription | null>;
  savePrescription(
    visitId: string,
    value: Prescription,
    issue: boolean,
  ): Promise<Prescription>;
  getMedicalHistory(
    patientProfileId: string,
    signal?: AbortSignal,
  ): Promise<MedicalHistory>;
  saveMedicalHistory(
    patientProfileId: string,
    value: MedicalHistory,
  ): Promise<MedicalHistory>;
  listPatientAppointments(
    patientProfileId: string,
    query: { page: number; size: number; date: string; status: string },
    signal?: AbortSignal,
  ): Promise<PatientAppointmentPage>;
  listPastVisits(
    currentVisitId: string,
    signal?: AbortSignal,
  ): Promise<PastVisit[]>;
  listPastVisitsPage(
    currentVisitId: string,
    query: { page: number; size: number; date: string },
    signal?: AbortSignal,
  ): Promise<PastVisitPage>;
  listResultSheets(
    visitId: string,
    signal?: AbortSignal,
  ): Promise<ResultSheet[]>;
  amendResult(
    visitId: string,
    reason: string,
    changes?: AmendChanges,
  ): Promise<ResultSheet[]>;
}

/** Runtime bác sĩ luôn truy cập backend thật. */
export function getDoctorExamApi(): DoctorExamApi {
  return doctorLiveApi;
}
