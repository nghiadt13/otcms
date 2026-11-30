import type { TreatmentDirection } from "@/lib/domain/injuryLabels";

// Hai ô lời dặn gắn với hướng điều trị chọn ở tab Khám bệnh. BE kiểm cùng luật này (MSG-39):
// lời dặn có chữ thì bản khám phải đã chọn hướng điều trị tương ứng.

export const ADVICE_FIELD_DIRECTION = {
  homeCareAdvice: "HOME_CARE",
  rehabilitationAdvice: "PHYSICAL_THERAPY",
} as const satisfies Record<string, TreatmentDirection>;

export type DirectionBoundAdviceKey = keyof typeof ADVICE_FIELD_DIRECTION;

type AdviceTexts = Partial<
  Record<DirectionBoundAdviceKey, string | null | undefined>
>;

/** Hướng điều trị không được bỏ chọn vì lời dặn tương ứng đã có nội dung. */
export function directionsLockedByAdvice(
  advice: AdviceTexts | null | undefined,
): TreatmentDirection[] {
  if (!advice) return [];
  return (
    Object.entries(ADVICE_FIELD_DIRECTION) as Array<
      [DirectionBoundAdviceKey, TreatmentDirection]
    >
  )
    .filter(([key]) => (advice[key] ?? "").trim() !== "")
    .map(([, direction]) => direction);
}
