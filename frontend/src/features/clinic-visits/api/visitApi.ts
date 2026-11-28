import { apiRequest } from "@/lib/api/client";
import {
  DEFAULT_PAGE_SIZE,
  toQueryString,
  type PageQuery,
  type PageResponse,
} from "@/lib/api/pagination";
import type {
  VisitListItem,
  VisitListQuery,
  VisitProgress,
  VisitSummary,
} from "../types/visitProgress";

// Danh sách lượt khám (UC34) đọc từ GET /api/v1/me/visits/pages: lượt đang mở và lượt check-in trong 7 ngày gần
// nhất của hồ sơ bản thân và người thân đã xác nhận (BR-19). Lọc và phân trang được làm ở backend.

function summaryOf(item: VisitListItem): VisitSummary {
  return {
    id: item.visitId,
    visitDate: item.visitDate,
    status: item.status,
    patient: {
      id: item.patientProfileId,
      fullName: item.patientName,
      relationship: item.relationship,
    },
  };
}

/**
 * GET /api/v1/me/visits/pages. Backend lọc và phân trang tại database; giữ thứ tự mới trước.
 */
export async function listVisits(
  query: VisitListQuery & PageQuery,
  signal?: AbortSignal,
): Promise<PageResponse<VisitSummary>> {
  const page = await apiRequest<{
    items: VisitListItem[];
    page: number;
    size: number;
    totalItems: number;
    totalPages: number;
  }>(
    `/api/v1/me/visits/pages${toQueryString({
      when: query.when,
      patientId: query.patientId,
      page: query.page ?? 0,
      size: query.size ?? DEFAULT_PAGE_SIZE,
    })}`,
    { signal },
  );
  return { ...page, items: page.items.map(summaryOf) };
}

/**
 * GET /api/v1/visits/{id}/progress (BE, UC34): số người phía trước, số thứ tự, có đang được gọi hay
 * không, và các chỉ định của lượt. Không trả kết quả khám (BR-35). BE trả 404 MSG-41 khi lượt không có
 * và 403 MSG-40 khi tài khoản không được xem lượt này; lỗi đi nguyên qua ApiError.
 */
export function getVisitProgress(
  visitId: string,
  signal?: AbortSignal,
): Promise<VisitProgress> {
  return apiRequest<VisitProgress>(
    `/api/v1/visits/${encodeURIComponent(visitId)}/progress`,
    { signal },
  );
}

/**
 * Dòng tóm tắt của một lượt (người khám, ngày, trạng thái) để trang chi tiết ghi rõ đây là lượt của ai.
 * Tìm trong GET /api/v1/me/visits; lượt cũ hơn 7 ngày không còn trong danh sách thì trả null.
 */
export async function findVisitSummary(
  visitId: string,
  signal?: AbortSignal,
): Promise<VisitSummary | null> {
  const items = await apiRequest<VisitListItem[]>("/api/v1/me/visits", {
    signal,
  });
  const item = items.find((visit) => visit.visitId === visitId);
  return item ? summaryOf(item) : null;
}
