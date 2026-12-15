import { apiRequest, publicApiRequest } from "@/lib/api/client";
import { toQueryString } from "@/lib/api/pagination";
export { getCurrentClinicArrivalProof } from "@/lib/api/clinicArrivalApi";

export type ReceptionReturnCandidate = {
  visitId: string;
  firstCheckInAt: string;
  returnDeadline: string;
  doctorProfileId: string;
  doctorName: string;
  roomId: string;
  roomLabel: string;
};

export function getReceptionReturnCandidate(
  patientProfileId: string,
  signal?: AbortSignal,
) {
  return apiRequest<ReceptionReturnCandidate | undefined>(
    `/api/v1/reception/patients/${encodeURIComponent(patientProfileId)}/return-candidate`,
    { signal },
  );
}

export function returnReceptionVisit(visitId: string) {
  return apiRequest<{
    messageCode: string;
    data: {
      visitId: string;
      status: "WAITING";
      queueNumber: number;
      doctorProfileId: string;
      doctorName: string;
      roomId: string;
      roomLabel: string;
    };
  }>(`/api/v1/visits/${encodeURIComponent(visitId)}/returns`, {
    method: "POST",
  });
}

export type ReceptionPatient = {
  patientProfileId: string;
  patientCode?: string | null;
  fullName: string;
  phoneCanonical: string;
  dateOfBirth: string;
};

export type EmailOwnerType = "PATIENT" | "RELATIVE";

export type ReceptionPatientDetail = ReceptionPatient & {
  phoneOwnerType: "PATIENT" | "GUARDIAN";
  gender: "MALE" | "FEMALE" | "OTHER";
  address: string | null;
  nationalId: string | null;
  identityDocumentType: "CCCD" | "PERSONAL_ID" | "PASSPORT" | null;
  email?: string | null;
  emailOwnerType?: EmailOwnerType | null;
  hasAccount?: boolean;
  version: number;
};
export type ReceptionPatientInput = {
  fullName: string;
  phone: string;
  phoneOwnerType: "PATIENT" | "GUARDIAN";
  dateOfBirth: string;
  gender: "MALE" | "FEMALE" | "OTHER";
  address: string;
  nationalId: string | null;
  identityDocumentType: "CCCD" | "PERSONAL_ID" | "PASSPORT" | null;
  email: string | null;
  emailOwnerType: EmailOwnerType | null;
};
export function getReceptionPatient(id: string) {
  return apiRequest<ReceptionPatientDetail>(
    `/api/v1/patient-profiles/${encodeURIComponent(id)}`,
  );
}
export function matchReceptionPatients(
  phone: string,
  dateOfBirth: string,
  fullName?: string,
) {
  const params = toQueryString({ phone, dateOfBirth, fullName });
  return apiRequest<{ items: ReceptionPatient[] }>(
    `/api/v1/patient-profiles/matches${params}`,
  );
}
export function createPatientProfile(input: ReceptionPatientInput) {
  return apiRequest<ReceptionPatient>("/api/v1/patient-profiles", {
    method: "POST",
    body: JSON.stringify(input),
  });
}
export function updatePatientProfile(
  id: string,
  input: ReceptionPatientInput,
  version: number,
) {
  return apiRequest<ReceptionPatientDetail>(
    `/api/v1/patient-profiles/${encodeURIComponent(id)}`,
    {
      method: "PUT",
      body: JSON.stringify({ ...input, version }),
    },
  );
}

export type ReceptionAppointment = {
  id: string;
  patientProfileId: string;
  patientCode?: string | null;
  patientName: string | null;
  serviceId: string;
  serviceName: string | null;
  servicePrice: number | null;
  doctorId: string | null;
  doctorDisplayName: string | null;
  status: string;
  purpose?: string | null;
  startTime: string;
  visitId: string | null;
  examFeePaid: boolean | null;
  examFeeStatus?: string | null;
  receptionQueueNumber?: number | null;
  calledCounterLabel?: string | null;
};

export type ReceptionAppointmentPage = {
  items: ReceptionAppointment[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
};

export type ReceptionAvailabilitySlot = {
  serviceId: string;
  doctorId: string;
  doctorDisplayName: string;
  startTime: string;
  endTime: string;
  occupiedUntil: string;
  shiftId: string;
  shiftStartsAt: string;
  shiftEndsAt: string;
};

export type ReceptionArrival = {
  appointmentId: string;
  patientProfileId: string;
  source: string;
  arrivedAt: string;
  state: string;
  recordedAt: string;
};

export type ReceptionArrivalWorklist = {
  date: string;
  size: number;
  nextCursor: string | null;
  hasMore: boolean;
  items: ReceptionArrival[];
};

export type ReceptionQueue = {
  date: string;
  size: number;
  nextCursor: string | null;
  hasMore: boolean;
  items: {
    queueEntryId: string;
    visitId: string;
    arrivedAt: string;
    status: string;
    position: number;
    currentStage: string | null;
    currentRoom: string | null;
  }[];
};

export function searchReceptionPatients(query: string, signal?: AbortSignal) {
  const params = toQueryString({ query: query.trim(), page: 0, size: 20 });
  return apiRequest<{ content: ReceptionPatient[] }>(
    `/api/v1/patient-profiles${params}`,
    { signal },
  ).then((page) => page.content);
}

export function getReceptionVerificationProfile(
  patientProfileId: string,
  signal?: AbortSignal,
) {
  return apiRequest<{
    patientProfileId: string;
    fullName: string;
    dateOfBirth: string;
  }>(`/api/v1/patient-profiles/${patientProfileId}/reception-verification`, {
    signal,
  });
}

export function listReceptionAppointments(
  query: {
    from?: string;
    to?: string;
    patientProfileId?: string;
    status?: string;
    keyword?: string;
    page?: number;
    size?: number;
  },
  signal?: AbortSignal,
) {
  const params = toQueryString({
    ...query,
    page: query.page ?? 0,
    size: query.size ?? 100,
  });
  return apiRequest<ReceptionAppointmentPage>(`/api/v1/appointments${params}`, {
    signal,
  });
}

export type ReceptionClinicService = {
  id: string;
  name: string;
  description: string | null;
  type: "EXAMINATION" | "IMAGING" | "LABORATORY";
  price: number;
  durationMinutes: number;
  active: boolean;
};

/** Service catalog visible to reception staff; served by the live clinic catalog. */
export function listReceptionClinicServices(signal?: AbortSignal) {
  return apiRequest<{ items: ReceptionClinicService[] }>(
    "/api/v1/staff/clinic-services",
    { signal },
  );
}

export function getReceptionAppointment(id: string, signal?: AbortSignal) {
  return apiRequest<ReceptionAppointment>(`/api/v1/appointments/${id}`, {
    signal,
  });
}

export function getStaffAppointmentAvailability(
  query: { serviceId: string; from: string; to: string; doctorId?: string },
  signal?: AbortSignal,
) {
  const params = toQueryString(query);
  return apiRequest<{ slots: ReceptionAvailabilitySlot[] }>(
    `/api/v1/staff/appointments/availability${params}`,
    { signal },
  );
}

export function getAppointmentReassignmentAvailability(
  appointmentId: string,
  from: string,
  to: string,
  signal?: AbortSignal,
) {
  const params = toQueryString({ from, to });
  return apiRequest<{ slots: ReceptionAvailabilitySlot[] }>(
    `/api/v1/appointments/${appointmentId}/reassignment-availability${params}`,
    { signal },
  );
}

export function createReceptionAppointment(input: {
  patientProfileId: string;
  serviceId: string;
  doctorId: string;
  shiftId?: string;
  startTime: string;
  purpose: string;
}) {
  return apiRequest<ReceptionAppointment>("/api/v1/appointments", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function reassignReceptionAppointment(input: {
  appointmentId: string;
  doctorId: string;
  reason: string;
}) {
  return apiRequest<ReceptionAppointment>(
    `/api/v1/appointments/${input.appointmentId}/reassign`,
    {
      method: "POST",
      body: JSON.stringify({
        doctorId: input.doctorId,
        reason: input.reason.trim(),
      }),
    },
  );
}

export function getReceptionRescheduleAvailability(
  appointmentId: string,
  from: string,
  to: string,
  signal?: AbortSignal,
) {
  return apiRequest<{ slots: ReceptionAvailabilitySlot[] }>(
    `/api/v1/appointments/${encodeURIComponent(appointmentId)}/reschedule-availability${toQueryString({ from, to })}`,
    { signal },
  );
}

export function rescheduleReceptionAppointment(input: {
  appointmentId: string;
  doctorId: string;
  startTime: string;
  reason: string;
}) {
  return apiRequest<ReceptionAppointment>(
    `/api/v1/appointments/${encodeURIComponent(input.appointmentId)}/reschedule`,
    {
      method: "PATCH",
      body: JSON.stringify({
        doctorId: input.doctorId,
        startTime: input.startTime,
        reason: input.reason.trim(),
      }),
    },
  );
}

export function cancelReceptionAppointment(input: {
  appointmentId: string;
  reason: string;
  clinicFault: boolean;
}) {
  return apiRequest<ReceptionAppointment>(
    `/api/v1/appointments/${encodeURIComponent(input.appointmentId)}/cancel`,
    {
      method: "POST",
      body: JSON.stringify({
        reason: input.reason.trim(),
        clinicFault: input.clinicFault,
      }),
    },
  );
}

export function listReceptionArrivals(
  query: { date: string; state?: string; cursor?: string | null },
  signal?: AbortSignal,
) {
  const params = toQueryString({ ...query, size: 100 });
  return apiRequest<ReceptionArrivalWorklist>(
    `/api/v1/appointment-arrivals${params}`,
    { signal },
  );
}

export function recordManualReceptionArrival(input: {
  appointmentId: string;
  reason: string;
}) {
  return apiRequest<ReceptionArrival>(
    `/api/v1/appointments/${input.appointmentId}/arrivals/manual`,
    {
      method: "POST",
      body: JSON.stringify({ reason: input.reason.trim() }),
    },
  );
}

export function listWalkInReceptionQueue(
  date: string,
  signal?: AbortSignal,
  cursor?: string | null,
) {
  const params = toQueryString({ date, cursor, size: 100 });
  return apiRequest<ReceptionQueue>(`/api/v1/reception-queue${params}`, {
    signal,
  });
}

/** Kết quả check-in (A7): lượt đã vào hàng chờ với số thứ tự của bác sĩ và phòng của ca. */
export type ReceptionCheckIn = {
  appointmentId: string;
  visitId: string;
  checkedInAt: string;
  queueNumber: number;
  doctorName: string;
  roomLabel: string | null;
};

export function checkInAppointment(input: {
  appointmentId: string;
  verifiedPatientProfileId: string;
  idempotencyKey: string;
}) {
  return apiRequest<ReceptionCheckIn>(
    `/api/v1/appointments/${input.appointmentId}/check-in`,
    {
      method: "POST",
      headers: { "Idempotency-Key": input.idempotencyKey },
      body: JSON.stringify({
        verifiedPatientProfileId: input.verifiedPatientProfileId,
      }),
    },
  );
}

export type ClinicalRoundOrder = {
  orderId: string;
  orderCode: string;
  serviceName: string;
  serviceType: string;
  priceSnapshot: number;
  orderStatus: string;
  paymentStatus: "PENDING_PAYMENT" | "PAID";
  diagnostic: {
    requestId: string;
    status: string;
    version: number;
    roomId: string | null;
    roomCode: string | null;
    displayLabel: string | null;
  } | null;
  laboratoryAssignment?: {
    roomId: string | null;
    status: string | null;
  } | null;
};
export type ClinicalOrderingRound = {
  roundId: string;
  visitId: string;
  patientProfileId: string;
  patientName: string | null;
  roundNumber: number;
  orderedAt: string;
  cashCounterQueuedAt?: string | null;
  orders: ClinicalRoundOrder[];
};
const CLINICAL_ORDERING_VISITS_PAGE_SIZE = 5;

export type ClinicalRoundVisitCounts = {
  total: number;
  payment: number;
  dispatch: number;
  sent: number;
};

export function listClinicalOrderingRounds(
  page = 0,
  signal?: AbortSignal,
  size = CLINICAL_ORDERING_VISITS_PAGE_SIZE,
) {
  return apiRequest<{
    items: ClinicalOrderingRound[];
    hasMore: boolean;
    counts?: ClinicalRoundVisitCounts | null;
  }>(`/api/v1/reception/clinical-ordering-rounds?page=${page}&size=${size}`, {
    signal,
  });
}
export type ImagingQueueRoom = {
  roomId: string;
  roomCode: string;
  displayLabel: string;
};
export type ImagingRoomAssignment = { serviceOrderId: string; roomId: string };

export async function listLaboratoryRooms(
  orderId: string,
  signal?: AbortSignal,
): Promise<ImagingQueueRoom[]> {
  const result = await apiRequest<{
    items: { id: string; code: string; label: string }[];
  }>(
    `/api/v1/reception/clinical-service-orders/${encodeURIComponent(orderId)}/eligible-laboratory-rooms`,
    { signal },
  );
  return result.items.map((room) => ({
    roomId: room.id,
    roomCode: room.code,
    displayLabel: room.label,
  }));
}

export async function dispatchLaboratoryOrder(
  orderId: string,
  roomId: string,
): Promise<void> {
  await apiRequest(
    `/api/v1/reception/clinical-service-orders/${encodeURIComponent(orderId)}/laboratory-dispatch`,
    {
      method: "POST",
      body: JSON.stringify({ roomId }),
    },
  );
}
export async function listClinicalImagingRoomOptions(
  serviceOrderIds: string[],
  signal?: AbortSignal,
) {
  const items: { serviceOrderId: string; items: ImagingQueueRoom[] }[] = [];
  for (let offset = 0; offset < serviceOrderIds.length; offset += 200) {
    const ids = serviceOrderIds
      .slice(offset, offset + 200)
      .map(encodeURIComponent)
      .join(",");
    const result = await apiRequest<{ items: typeof items }>(
      `/api/v1/reception/clinical-service-orders/eligible-imaging-rooms?serviceOrderIds=${ids}`,
      { signal },
    );
    items.push(...result.items);
  }
  return items;
}
export function dispatchClinicalImagingRound(
  roundId: string,
  assignments: ImagingRoomAssignment[],
) {
  return apiRequest<{ diagnosticRequestIds: string[] }>(
    `/api/v1/reception/clinical-ordering-rounds/${encodeURIComponent(roundId)}/imaging-dispatch`,
    { method: "POST", body: JSON.stringify({ assignments }) },
  );
}

// Hàng chờ theo phòng (UC-32, UC-33). Thứ tự hàng do BE quyết (sort_order); FE chỉ hiển thị.
// Lỗi nghiệp vụ đi qua ApiError và đổi sang mã MSG bằng messageFromError.

/** Khu hàng chờ: phòng khám (EXAM), hàng đọc kết quả của phòng khám (RESULT_REVIEW, UC-33) hoặc phòng dịch vụ (SERVICE, UC-46). */
export type RoomQueueStage = "EXAM" | "SERVICE" | "RESULT_REVIEW";

/** Một lượt trong hàng của phòng (BE: QueueRoomDtos.Entry). `status`: WAITING, CALLED, IN_EXAMINATION, ABSENT, AWAITING_CONCLUSION... */
export type RoomQueueEntry = {
  id: string;
  visitId: string;
  queueNumber: number | null;
  stage: RoomQueueStage;
  status: string;
  sortOrder: number;
};

/** Kết quả của thao tác gọi, vắng, đưa lại (BE: QueueRoomDtos.Updated). */
export type RoomQueueUpdate = { messageCode: string; entry: RoomQueueEntry };

/** Hàng của một phòng hôm nay theo thứ tự hàng. Bỏ trống `stage` để lấy hàng gộp 1:1 (EXAM + RESULT_REVIEW). */
export function listRoomQueue(
  roomId: string,
  stage?: RoomQueueStage,
  signal?: AbortSignal,
) {
  const params = stage ? toQueryString({ stage }) : "";
  return apiRequest<RoomQueueEntry[]>(
    `/api/v1/queue/rooms/${encodeURIComponent(roomId)}${params}`,
    { signal },
  );
}

/**
 * Gọi người kế tiếp của phòng. Không truyền `stage` thì BE tự chọn: hàng đọc kết quả trước, hết mới đến
 * hàng khám (BR-29, UC-33). BE trả MSG-42 khi đang có người được gọi hoặc đang khám.
 */
export function callNextInRoom(roomId: string, stage?: RoomQueueStage) {
  const params = toQueryString({ stage });
  return apiRequest<RoomQueueUpdate>(
    `/api/v1/queue/rooms/${encodeURIComponent(roomId)}/call-next${params}`,
    { method: "POST" },
  );
}

/** Đánh dấu vắng cho người đang được gọi (CALLED). */
export function markQueueEntryAbsent(entryId: string) {
  return apiRequest<RoomQueueUpdate>(
    `/api/v1/queue/entries/${encodeURIComponent(entryId)}/absence`,
    { method: "POST" },
  );
}

/**
 * Đưa người vắng (trong ngày) quay lại hàng. `beforeEntryId` là người đang chờ đứng sau để chèn
 * trước; null nghĩa là cuối hàng. Lý do bắt buộc (BE trả MSG-39 khi rỗng).
 */
export function returnQueueEntry(
  entryId: string,
  input: { beforeEntryId: string | null; reason: string },
) {
  return apiRequest<RoomQueueUpdate>(
    `/api/v1/queue/entries/${encodeURIComponent(entryId)}/return`,
    {
      method: "POST",
      body: JSON.stringify({
        beforeEntryId: input.beforeEntryId,
        reason: input.reason.trim(),
      }),
    },
  );
}

/** Số đang gọi của phòng cho màn hình công khai (chỉ có số, không có tên bệnh nhân). */
export function getRoomNowServing(roomId: string, signal?: AbortSignal) {
  return publicApiRequest<number[]>(
    `/api/v1/public/queue/rooms/${encodeURIComponent(roomId)}/now-serving`,
    { signal },
  );
}

export type ReceptionCounterClaim = {
  appointmentId: string;
  claimedByAccountId: string;
  holderLabel: string;
  expiresAt: string;
};

export type ReceptionCounterClaimsState = {
  currentAccountId: string;
  assignedCounterLabel: string | null;
  claims: ReceptionCounterClaim[];
  onActiveShift?: boolean;
};

export type ReceptionClaimResult = {
  claimed: boolean;
  claim: ReceptionCounterClaim | null;
  conflictMessage: string | null;
};

/** Nhãn quầy theo ca làm việc hôm nay của lễ tân đăng nhập và các hồ sơ đang được giữ chỗ. */
export function getReceptionCounterClaimsState(signal?: AbortSignal) {
  return apiRequest<ReceptionCounterClaimsState>(
    "/api/v1/reception/counter-claims",
    { signal },
  );
}

/** Giữ chỗ atomic hồ sơ đầu tiên chưa bị quầy khác gọi trong danh sách ứng viên. */
export function claimNextReceptionAppointment(
  candidateAppointmentIds: string[],
) {
  return apiRequest<ReceptionCounterClaim | undefined>(
    "/api/v1/reception/counter-claims/claim-next",
    {
      method: "POST",
      body: JSON.stringify({ candidateAppointmentIds }),
    },
  );
}

/** Giữ chỗ một hồ sơ cụ thể khi lễ tân bấm Hỗ trợ tiếp nhận. */
export function claimReceptionAppointment(appointmentId: string) {
  return apiRequest<ReceptionClaimResult>(
    `/api/v1/reception/counter-claims/${encodeURIComponent(appointmentId)}`,
    { method: "POST" },
  );
}

/** Nhả giữ chỗ khi đóng màn tiếp nhận hoặc sau khi check-in hoàn tất. */
export function releaseReceptionAppointmentClaim(appointmentId: string) {
  return apiRequest<void>(
    `/api/v1/reception/counter-claims/${encodeURIComponent(appointmentId)}`,
    { method: "DELETE" },
  );
}

export type CounterTicketKind =
  "WALK_IN" | "UNPAID_APPOINTMENT" | "CASH_CLINICAL_ORDER";

export type CounterTicketItem = {
  entryId: string;
  clinicDate: string;
  queueNumber: number;
  kind: CounterTicketKind;
  status: "WAITING" | "CALLED" | "ABSENT" | "LEFT_RECEPTION";
  displayName: string | null;
  phone: string | null;
  serviceType:
    "BOOKING" | "APPOINTMENT_PAYMENT" | "CLINICAL_ORDER_PAYMENT" | null;
  visitId: string | null;
  appointmentId: string | null;
  serviceOrderRoundId: string | null;
  arrivedAt: string;
  calledAt: string | null;
  absentAt: string | null;
  leftAt: string | null;
  exitReason: string | null;
};

export type CounterQueueListResponse = {
  clinicDate: string;
  items: CounterTicketItem[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
};

export function listReceptionCounterQueue(
  query: { page?: number; size?: number; search?: string } = {},
  signal?: AbortSignal,
) {
  const params = toQueryString({
    page: query.page ?? 0,
    size: query.size ?? 5,
    search: query.search?.trim() || undefined,
  });
  return apiRequest<CounterQueueListResponse>(
    `/api/v1/reception/counter-queue${params}`,
    { signal },
  );
}

export function issueWalkInCounterTicketManual(input?: {
  displayName?: string;
  phone?: string;
  serviceType?: "BOOKING" | "APPOINTMENT_PAYMENT" | "CLINICAL_ORDER_PAYMENT";
}) {
  return apiRequest<CounterTicketItem>(
    "/api/v1/reception/counter-queue/walk-in",
    {
      method: "POST",
      body: JSON.stringify({
        displayName: input?.displayName?.trim() || null,
        phone: input?.phone?.trim() || null,
        serviceType: input?.serviceType ?? null,
      }),
    },
  );
}

export function callNextCounterTicket() {
  return apiRequest<CounterTicketItem | undefined>(
    "/api/v1/reception/counter-queue/call-next",
    { method: "POST" },
  );
}

export function callCounterTicket(entryId: string) {
  return apiRequest<CounterTicketItem>(
    `/api/v1/reception/counter-queue/${encodeURIComponent(entryId)}/call`,
    { method: "POST" },
  );
}

export function markCounterTicketAbsent(entryId: string) {
  return apiRequest<CounterTicketItem>(
    `/api/v1/reception/counter-queue/${encodeURIComponent(entryId)}/absent`,
    { method: "POST" },
  );
}

export function recallCounterTicket(entryId: string) {
  return apiRequest<CounterTicketItem>(
    `/api/v1/reception/counter-queue/${encodeURIComponent(entryId)}/recall`,
    { method: "POST" },
  );
}

export type CounterDispatchTarget = {
  entryId: string;
  action: "OPEN_APPOINTMENT" | "OPEN_CASH_PAYMENT" | "OPEN_PATIENT_SEARCH";
  patientProfileId: string | null;
  patientCode: string | null;
  patientName: string | null;
  appointmentId: string | null;
  visitId: string | null;
  searchHint: string;
  notice: string | null;
};

export function getCounterTicketDispatchTarget(entryId: string) {
  return apiRequest<CounterDispatchTarget>(
    `/api/v1/reception/counter-queue/${encodeURIComponent(entryId)}/dispatch-target`,
  );
}

export function completeCounterTicket(
  entryId: string,
  input?: { visitId?: string; reason?: string },
) {
  return apiRequest<CounterTicketItem>(
    `/api/v1/reception/counter-queue/${encodeURIComponent(entryId)}/complete`,
    {
      method: "POST",
      body: JSON.stringify({
        visitId: input?.visitId ?? null,
        reason: input?.reason ?? "CARE_STARTED",
      }),
    },
  );
}
