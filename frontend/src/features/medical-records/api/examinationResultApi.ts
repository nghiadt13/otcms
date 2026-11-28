import { apiRequest } from "@/lib/api/client";
import { clone, mockDelay, mockFail, paginate } from "@/lib/api/mockServer";
import {
  toQueryString,
  type PageQuery,
  type PageResponse,
} from "@/lib/api/pagination";
import type {
  ExaminationResult,
  ResultCounts,
  ResultVisitListQuery,
  ResultVisitSummary,
} from "../types/examinationResult";
import {
  RESULT_CHANGED_VISIT_ID,
  RESULT_FORBIDDEN_VISIT_ID,
  RESULT_LIST_ERROR_PATIENT_ID,
} from "./examinationResultMockData";
import { MOCK_VISITS } from "./examinationResultMockVisits";

// Mẫu chỉ dùng trong unit test; ứng dụng thật đọc kết quả từ API của Spring Boot.
// Tên ICD-10 (title) do BE điền từ danh mục; FE không còn danh mục riêng.
const USE_MOCK = process.env.NODE_ENV === "test";

const latency = (signal?: AbortSignal) =>
  mockDelay(process.env.NODE_ENV === "test" ? 0 : 300, signal);

function mockSummaries(patientId: string | undefined): ResultVisitSummary[] {
  return MOCK_VISITS.filter(
    ({ result }) => !patientId || result.patient.id === patientId,
  )
    .map(({ serviceName, result }) => ({
      visitId: result.visitId,
      visitDate: result.visitDate,
      status: result.status,
      serviceName,
      patient: result.patient,
    }))
    .sort((a, b) => b.visitDate.localeCompare(a.visitDate));
}

function mockVisitOrFail(visitId: string): ExaminationResult {
  if (visitId === RESULT_FORBIDDEN_VISIT_ID) mockFail(403, "MSG-40");
  if (visitId === RESULT_CHANGED_VISIT_ID) mockFail(409, "MSG-42");
  const found = MOCK_VISITS.find(({ result }) => result.visitId === visitId);
  if (!found) mockFail(404, "MSG-41");
  return clone(found.result);
}

/** GET /api/v1/visits/results: page/filter đều được áp dụng tại backend. */
export async function listVisitResults(
  query: ResultVisitListQuery & PageQuery,
  signal?: AbortSignal,
): Promise<PageResponse<ResultVisitSummary, { counts: ResultCounts }>> {
  if (!USE_MOCK) {
    const qs = toQueryString({
      patientId: query.patientId,
      from: query.from,
      status: query.status,
      page: query.page,
      size: query.size,
    });
    return apiRequest<
      PageResponse<ResultVisitSummary, { counts: ResultCounts }>
    >(`/api/v1/visits/results${qs}` as const, { signal });
  }
  await latency(signal);
  if (query.patientId === RESULT_LIST_ERROR_PATIENT_ID) mockFail(500, "MSG-04");
  const allInRange = mockSummaries(query.patientId).filter(
    (item) => !query.from || item.visitDate >= query.from,
  );
  const filtered = allInRange.filter(
    (item) => !query.status || item.status === query.status,
  );
  const counts = {
    total: allInRange.length,
    completed: allInRange.filter((item) => item.status === "COMPLETED").length,
    incomplete: allInRange.filter((item) => item.status === "INCOMPLETE")
      .length,
  };
  return clone({ ...paginate(filtered, query), counts });
}

/** GET /api/v1/visits/{visitId}/results: 403 MSG-40, 404 MSG-41, 409 MSG-42 khi không xem được. */
export async function getVisitResult(
  visitId: string,
  signal?: AbortSignal,
): Promise<ExaminationResult> {
  if (!USE_MOCK)
    return apiRequest<ExaminationResult>(
      `/api/v1/visits/${encodeURIComponent(visitId)}/results` as const,
      { signal },
    );
  await latency(signal);
  return mockVisitOrFail(visitId);
}
