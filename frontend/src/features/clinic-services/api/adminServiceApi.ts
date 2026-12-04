import { apiRequest } from "@/lib/api/client";
import {
  toQueryString,
  type PageQuery,
  type PageResponse,
} from "@/lib/api/pagination";
import {
  createServiceCatalog,
  updateServiceCatalog,
  discontinueServiceCatalog,
  activateServiceCatalog,
} from "./serviceCatalogApi";
import type {
  ServiceCatalogDetail,
  ServiceCatalogQuery,
  ServiceWriteRequest,
} from "../types/serviceCatalog";
export type AdminService = ServiceCatalogDetail;
export type AdminServiceInput = ServiceWriteRequest;
export function listAdminServices(
  query: ServiceCatalogQuery & PageQuery,
  signal?: AbortSignal,
): Promise<PageResponse<AdminService>> {
  const active =
    query.status === "ACTIVE"
      ? true
      : query.status === "DISCONTINUED"
        ? false
        : undefined;
  return apiRequest<PageResponse<AdminService>>(
    `/api/v1/admin/clinic-services/page${toQueryString({
      q: query.q,
      type: query.type,
      active,
      page: query.page ?? 0,
      size: query.size ?? 10,
    })}`,
    { signal },
  );
}
export function saveAdminService(
  id: string | undefined,
  input: AdminServiceInput,
) {
  return id ? updateServiceCatalog(id, input) : createServiceCatalog(input);
}
export async function setAdminServiceActive(
  id: string,
  active: boolean,
): Promise<void> {
  if (active) await activateServiceCatalog(id);
  else await discontinueServiceCatalog(id);
}
export * from "./serviceDoctorAssignmentApi";
