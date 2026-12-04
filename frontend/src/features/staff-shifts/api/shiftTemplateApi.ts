import { apiRequest } from "@/lib/api/client";

export type ShiftTemplate = {
  id: string;
  code: string;
  displayName: string;
  startsAtLocal: string;
  endsAtLocal: string;
  endDayOffset: number;
  slotDurationMinutes: number;
  endBufferMinutes: number;
  active: boolean;
  version: number;
};

const path = "/api/v1/admin/shift-templates";
export const listShiftTemplates = (signal?: AbortSignal) =>
  apiRequest<{ items: ShiftTemplate[] }>(path, { signal });
export const updateShiftTemplate = (template: ShiftTemplate) =>
  apiRequest<ShiftTemplate>(`${path}/${template.id}`, {
    method: "PUT",
    body: JSON.stringify({
      displayName: template.displayName,
      startsAtLocal: template.startsAtLocal,
      endsAtLocal: template.endsAtLocal,
      endDayOffset: template.endDayOffset,
      slotDurationMinutes: template.slotDurationMinutes,
      endBufferMinutes: template.endBufferMinutes,
      active: template.active,
      version: template.version,
    }),
  });
