import type {
  ClinicalOrderPaymentStatus,
  ClinicalOrderStatus,
  ServiceOrderStatus,
  VisitStatus,
} from "@/lib/domain/clinicVisit";

// Kiểu dữ liệu của luồng khám bệnh bác sĩ (R3: UC35–UC45, UC49, UC50). Hình dạng bám theo
// hợp đồng BE `product` (clinical, diagnostic, appointment); trường BE chưa trả thì để null.

/** Trạng thái hiển thị ở "Bệnh nhân hôm nay": lượt khám, hoặc lịch hẹn chưa đến. */
export type TodayStatus = VisitStatus | "NOT_ARRIVED";

export type TodayPatient = {
  /** Mã lịch hẹn; null với bệnh nhân vãng lai. */
  appointmentId: string | null;
  /** Mã lượt khám; null khi lịch hẹn chưa check-in nên chưa mở được. */
  visitId: string | null;
  patientProfileId: string | null;
  patientName: string;
  /** Tuổi theo ngày khám (BE trả trong danh sách bác sĩ); null khi thiếu ngày sinh. */
  age: number | null;
  sex: "Nam" | "Nữ" | "Khác" | null;
  patientCode: string | null;
  serviceName: string;
  /** Giờ hẹn (ISO) hoặc giờ tiếp nhận với vãng lai; null khi chưa có. */
  scheduledAt: string | null;
  /** Số thứ tự trong hàng chờ của bác sĩ; null khi chưa đến (chưa có lượt). */
  queueNumber: number | null;
  source: "BOOKED" | "WALK_IN";
  status: TodayStatus;
  /** Chỉ định cận lâm sàng; có khi lượt chờ kết luận (UC-35). */
  serviceOrders?: TodayServiceOrder[];
};

/** Chỉ định hiện trong dòng bệnh nhân hôm nay: tên, trạng thái và thanh toán. */
export type TodayServiceOrder = {
  id: string;
  serviceName: string;
  status: ClinicalOrderStatus;
  paymentStatus: ClinicalOrderPaymentStatus;
};

/** Thông tin tối thiểu của bệnh nhân trong workspace khám (BR-13). */
export type VisitContext = {
  visitId: string;
  appointmentId: string | null;
  patientProfileId: string | null;
  doctorProfileId: string | null;
  patientName: string | null;
  /** BE chưa trả tuổi, giới tính, mã bệnh nhân cho bác sĩ: null cho tới khi có. */
  age: number | null;
  sex: "Nam" | "Nữ" | "Khác" | null;
  patientCode: string | null;
  allergies: string;
  /** false: chưa đọc được tiền sử (lỗi mạng/quyền); "Chưa ghi nhận" khi đó là sai, phải cảnh báo. */
  allergiesLoaded: boolean;
  medicalHistory: string;
  status: VisitStatus | null;
  serviceName: string | null;
  scheduledAt: string | null;
  source: "BOOKED" | "WALK_IN" | null;
};

export type ExaminationStatus = "DRAFT" | "COMPLETED";
export type DiagnosisType = "PRIMARY" | "SECONDARY";
export type Diagnosis = { code: string; type: DiagnosisType };

/** Nội dung bác sĩ nhập ở UC29. */
export type ExaminationInput = {
  reasonForVisit: string;
  symptoms: string;
  examinationFindings: string;
  injuryBodySite: string;
  injurySide: string;
  injuryMechanism: string;
  injuryDescription?: string;
  treatmentDirections?: string[];
  diagnoses: Diagnosis[];
};

export type Examination = ExaminationInput & {
  /** null: lượt khám chưa có bản ghi khám nào. */
  status: ExaminationStatus | null;
  version: number | null;
};

/** Lời dặn sau khám (UC42): chăm sóc, vận động, phục hồi, dấu hiệu cảnh báo, mốc ngày tái khám dự kiến. */
export type AdviceInput = {
  homeCareAdvice: string;
  activityAdvice: string;
  rehabilitationAdvice: string;
  warningSigns: string;
  followUpRecommendation: string;
  /** Ngày tái khám dự kiến (YYYY-MM-DD, chỉ ngày không kèm giờ) dùng để nhắc hẹn. */
  followUpDate?: string | null;
  followUpIndicated?: boolean | null;
};
export type Advice = AdviceInput & {
  examinationStatus: ExaminationStatus | null;
  updatedAt: string | null;
  version: number | null;
};

/** UC38: phần bác sĩ sửa sau khi lượt đã hoàn tất; phần vắng nghĩa là giữ nguyên. */
export type AmendChanges = {
  examination?: ExaminationInput;
  advice?: AdviceInput;
  prescription?: { items: PrescriptionLine[] };
};

export type ServiceKind = "IMAGING" | "LABORATORY";
export type CatalogKind = "EXAMINATION" | ServiceKind;

/** Dịch vụ trong danh mục phòng khám: khám (cho tái khám) hoặc cận lâm sàng (chỉ định). */
export type CatalogService = {
  id: string;
  name: string;
  kind: CatalogKind;
  price: number;
  /** X-quang, siêu âm, CT, MRI (chỉ CĐHA). */
  modality: string | null;
  description: string;
};

/** Một dòng trong phiếu chỉ định đang soạn. */
export type OrderDraftItem = {
  serviceId: string;
  clinicalReason: string;
  bodyArea: string;
  instructions: string;
};

/** Kết quả đọc phim gắn với một chỉ định CĐHA (UC42). */
export type ImagingResult = {
  requestId: string;
  /** Phiên bản dùng cho header X-Expected-Version của BE. */
  version: number;
  studyRef: string | null;
  /** Bác sĩ đã mở xem ảnh (diagnostic: REVIEWED); chỉ khi đó mới ghi được kết luận. */
  reviewed: boolean;
  findingsText: string;
  findingsVersion: number | null;
  findingsCompleted: boolean;
  reportId: string | null;
};

export type ParaclinicalOrder = {
  id: string;
  code: string | null;
  round: number | null;
  kind: ServiceKind;
  serviceId: string;
  serviceName: string;
  bodyArea: string;
  clinicalReason: string;
  price: number | null;
  status: ServiceOrderStatus;
  /** Chữ phụ cho trạng thái, ví dụ "Đã chụp, chờ bác sĩ đọc". */
  statusNote: string | null;
  /** BE cho hủy được ngay bây giờ (diagnostic: yêu cầu còn PENDING). */
  cancellable: boolean;
  imaging: ImagingResult | null;
};

export type LabResultLine = {
  indicator: string;
  value: string;
  unit: string;
  reference: string;
  /** Null is retained for older issued results that predate mandatory classification. */
  abnormal: boolean | null;
};
export type LabResult = {
  orderId: string;
  serviceName: string;
  lines: LabResultLine[];
  assessment?: LabResultAssessment | null;
};
export type LabResultAssessment = {
  text: string;
  assessedByAccountId: string;
  assessedAt: string;
};

export type PrescriptionLine = {
  medicine: string;
  dose: string;
  frequency: string;
  usage: string;
};
export type Prescription = {
  status: "DRAFT" | "ISSUED";
  id: string | null;
  version: number;
  lines: PrescriptionLine[];
  issuedAt: string | null;
};

export type PastLabValue = {
  indicator: string;
  value: string;
  unit: string | null;
  referenceRange: string | null;
  comment: string | null;
  abnormal: boolean | null;
};

export type PastLabGroup = {
  serviceName: string;
  values: PastLabValue[];
};

export type PastVisit = {
  visitId: string;
  visitDate: string;
  status: VisitStatus;
  primaryDiagnosis: string | null;
  advice: string | null;
  adviceSections?: Array<{ label: string; text: string }>;
  prescriptions: number;
  prescriptionItems?: Array<{
    medicine: string;
    dose: string;
    frequency: string;
    usage: string;
  }>;
  imaging: string[];
  imagingStudies?: Array<{
    imagingType: string | null;
    findingsText: string | null;
    studyRef: string | null;
  }>;
  laboratory: string[];
  laboratoryResults?: PastLabGroup[];
};

export type PastVisitPage = {
  items: PastVisit[];
  page: number;
  size: number;
  total: number;
};

export type ResultSheet = {
  documentId?: string;
  version: number;
  status: "CURRENT" | "REPLACED";
  issuedAt: string | null;
};

/** Việc nào đã có API thật. false: màn vẫn dựng, nút lưu bị khóa và có ghi chú chờ BE. */
export type DoctorCapabilities = {
  laboratoryOrders: boolean;
  orderListing: boolean;
  prescriptions: boolean;
  pastRecords: boolean;
  resultSheet: boolean;
  startExamination: boolean;
  /** BE hiện đòi tệp PDF báo cáo khi hoàn tất kết luận hình ảnh (R3 không đòi). */
  findingsReportPdfRequired: boolean;
};

export type CancelCause = "PATIENT_DECLINED" | "CLINIC_UNABLE";

/** Khu hàng của phòng khám bác sĩ: khám mới (EXAM) hoặc đọc kết quả cận lâm sàng (RESULT_REVIEW, UC32). */
export type RoomQueueStage = "EXAM" | "RESULT_REVIEW";

/** Một lượt trong hàng của phòng (BE: QueueRoomDtos.Entry). `status`: WAITING, CALLED, IN_EXAMINATION, ABSENT... */
export type RoomQueueEntry = {
  id: string;
  visitId: string;
  /** Lượt đọc kết quả giữ số khám cũ của lượt (R4-18). */
  queueNumber: number | null;
  stage: RoomQueueStage;
  status: string;
  /** Thứ tự trong hàng: số nhỏ được gọi trước. */
  sortOrder: number;
};

/** Kết quả gọi người kế tiếp (BE: QueueRoomDtos.Updated). `entry` là người vừa được gọi. */
export type RoomCallResult = { message: string; entry: RoomQueueEntry };
