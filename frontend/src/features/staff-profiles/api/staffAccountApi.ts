import { apiRequest } from "@/lib/api/client";
import type { StaffRole } from "@/lib/domain/clinicRoles";

export type StaffAccountStatus = "ACTIVE" | "INACTIVE";

export type IssuedStaffAccount = {
  accountId: string;
  username: string;
  role: StaffRole;
  temporaryPassword: string;
};

type StaffAccountListItem = {
  accountId: string;
  status: StaffAccountStatus;
};

export function createStaffAccount(input: {
  username: string;
  initialPassword: string;
  role: StaffRole;
}) {
  return apiRequest<{ accountId: string; username: string; role: StaffRole }>(
    "/api/v1/admin/staff-accounts",
    {
      method: "POST",
      body: JSON.stringify({
        ...input,
        role: input.role === "ORTHOPEDIC_DOCTOR" ? "DOCTOR" : input.role,
      }),
    },
  ).then((result): IssuedStaffAccount => ({
    ...result,
    role: input.role,
    temporaryPassword: input.initialPassword,
  }));
}

export async function listStaffAccountStatuses(
  signal?: AbortSignal,
): Promise<Record<string, StaffAccountStatus>> {
  if (process.env.NODE_ENV === "test") return {};
  try {
    const page = await apiRequest<{ items: StaffAccountListItem[] }>(
      "/api/v1/admin/staff-accounts?page=0&size=100",
      { signal },
    );
    const map: Record<string, StaffAccountStatus> = {};
    for (const item of page.items ?? []) {
      map[item.accountId] = item.status;
    }
    return map;
  } catch {
    return {};
  }
}

export function deactivateStaffAccount(accountId: string) {
  return apiRequest<StaffAccountListItem>(
    `/api/v1/admin/staff-accounts/${encodeURIComponent(accountId)}/deactivation`,
    { method: "POST" },
  );
}

export function activateStaffAccount(accountId: string) {
  return apiRequest<StaffAccountListItem>(
    `/api/v1/admin/staff-accounts/${encodeURIComponent(accountId)}/activation`,
    { method: "POST" },
  );
}
