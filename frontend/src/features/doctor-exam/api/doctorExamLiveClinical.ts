import { isApiError } from "@/lib/api/apiError";
import { apiRequest } from "@/lib/api/client";
import { isTreatmentDirection } from "@/lib/domain/injuryLabels";
import { EMPTY_EXAMINATION } from "../schema/examinationRules";
import type {
  Advice,
  AdviceInput,
  Diagnosis,
  Examination,
  ExaminationInput,
  ExaminationStatus,
} from "../types/doctorExam";

// Ghi nhận khám (UC37) và lời dặn (UC42) qua `clinical` của BE: GET/PUT /visits/{id}/examination,
// POST …/examination/completion, GET/PUT …/after-visit-advice. Chưa có bản ghi → 404 (MSG-41).

export type ExaminationDto = {
  reasonForVisit: string | null;
  symptoms: string | null;
  examinationFindings: string | null;
  injuryBodySite: string | null;
  injurySide: string | null;
  injuryMechanism: string | null;
  injuryDescription: string | null;
  treatmentDirections?: string[] | null;
  status: ExaminationStatus;
  diagnoses: Diagnosis[] | null;
  version: number | null;
};

export type AdviceDto = {
  homeCareAdvice: string | null;
  activityAdvice: string | null;
  rehabilitationAdvice: string | null;
  warningSigns: string | null;
  followUpRecommendation: string | null;
  followUpIndicated?: boolean | null;
  followUpDate?: string | null;
  examinationStatus: ExaminationStatus | null;
  updatedAt: string | null;
  version: number | null;
};

const root = (visitId: string) =>
  `/api/v1/visits/${encodeURIComponent(visitId)}` as const;

const text = (value: string | null | undefined) => value ?? "";

export function toExamination(dto: ExaminationDto): Examination {
  return {
    reasonForVisit: text(dto.reasonForVisit),
    symptoms: text(dto.symptoms),
    examinationFindings: text(dto.examinationFindings),
    injuryBodySite: text(dto.injuryBodySite),
    injurySide: text(dto.injurySide),
    injuryMechanism: text(dto.injuryMechanism),
    injuryDescription: text(dto.injuryDescription),
    // Bản ghi cũ có thể còn mã đã bỏ khỏi form (dùng thuốc, thủ thuật nơi khác); bỏ đi để form khớp checkbox.
    treatmentDirections: (dto.treatmentDirections ?? []).filter(
      isTreatmentDirection,
    ),
    diagnoses: dto.diagnoses ?? [],
    status: dto.status,
    version: dto.version,
  };
}

const notFound = (error: unknown) => isApiError(error) && error.status === 404;

export async function getExamination(
  visitId: string,
  signal?: AbortSignal,
): Promise<Examination> {
  try {
    return toExamination(
      await apiRequest<ExaminationDto>(`${root(visitId)}/examination`, {
        signal,
      }),
    );
  } catch (error) {
    if (notFound(error))
      return { ...EMPTY_EXAMINATION, status: null, version: null };
    throw error;
  }
}

/**
 * Form phẳng -> thân yêu cầu BE, đúng tên trường của BE. Bên chưa chọn gửi null để không thành mã nào;
 * hướng điều trị rỗng gửi null vì cột chỉ nhận từ 1 đến 4 mã.
 */
export function examinationPayload(input: ExaminationInput) {
  return {
    ...input,
    // Bỏ khoảng trắng hai đầu như kiểm tra khi hoàn thành; bản nháp chỉ toàn khoảng trắng gửi "".
    reasonForVisit: input.reasonForVisit.trim(),
    symptoms: input.symptoms.trim(),
    examinationFindings: input.examinationFindings.trim(),
    injuryBodySite: input.injuryBodySite.trim(),
    injuryMechanism: input.injuryMechanism.trim(),
    injuryDescription: input.injuryDescription?.trim(),
    injurySide: input.injurySide || null,
    treatmentDirections: input.treatmentDirections?.length
      ? input.treatmentDirections
      : null,
  };
}

export async function saveExamination(
  visitId: string,
  input: ExaminationInput,
  mode: "draft" | "complete",
): Promise<Examination> {
  const dto =
    mode === "draft"
      ? await apiRequest<ExaminationDto>(`${root(visitId)}/examination`, {
          method: "PUT",
          body: JSON.stringify(examinationPayload(input)),
        })
      : await apiRequest<ExaminationDto>(
          `${root(visitId)}/examination/completion`,
          { method: "POST", body: JSON.stringify(examinationPayload(input)) },
        );
  return toExamination(dto);
}

export function toAdvice(dto: AdviceDto): Advice {
  return {
    homeCareAdvice: text(dto.homeCareAdvice),
    activityAdvice: text(dto.activityAdvice),
    rehabilitationAdvice: text(dto.rehabilitationAdvice),
    warningSigns: text(dto.warningSigns),
    followUpRecommendation: text(dto.followUpRecommendation),
    followUpDate: text(dto.followUpDate),
    followUpIndicated: dto.followUpIndicated ?? null,
    examinationStatus: dto.examinationStatus,
    updatedAt: dto.updatedAt,
    version: dto.version,
  };
}

export function advicePayload(input: AdviceInput) {
  const followUpDate = input.followUpDate?.trim() || null;
  const hasFollowUp =
    followUpDate !== null || input.followUpRecommendation.trim().length > 0;
  return {
    homeCareAdvice: input.homeCareAdvice.trim(),
    activityAdvice: input.activityAdvice.trim(),
    rehabilitationAdvice: input.rehabilitationAdvice.trim(),
    warningSigns: input.warningSigns.trim(),
    followUpRecommendation: input.followUpRecommendation.trim(),
    followUpDate,
    followUpIndicated: input.followUpIndicated ?? hasFollowUp,
  };
}

export async function getAdvice(
  visitId: string,
  signal?: AbortSignal,
): Promise<Advice | null> {
  try {
    return toAdvice(
      await apiRequest<AdviceDto>(`${root(visitId)}/after-visit-advice`, {
        signal,
      }),
    );
  } catch (error) {
    if (notFound(error)) return null;
    throw error;
  }
}

export async function saveAdvice(
  visitId: string,
  input: AdviceInput,
): Promise<Advice> {
  return toAdvice(
    await apiRequest<AdviceDto>(`${root(visitId)}/after-visit-advice`, {
      method: "PUT",
      body: JSON.stringify(advicePayload(input)),
    }),
  );
}
