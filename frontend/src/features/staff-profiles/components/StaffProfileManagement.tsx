"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ConfirmActionDialog } from "@/components/admin/ConfirmActionDialog";
import { TablePagination } from "@/components/admin/TablePagination";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { notifyError, notifySuccess } from "@/lib/messages/notify";
import {
  activateStaffAccount,
  deactivateStaffAccount,
  listStaffAccountStatuses,
  type StaffAccountStatus,
} from "../api/staffAccountApi";
import { useStaffProfileList } from "../hooks/useStaffProfileList";
import type { StaffProfileListItem } from "../types/staffProfile";
import { StaffProfileCreateDialog } from "./StaffProfileCreateDialog";
import { StaffProfileDetailSheet } from "./StaffProfileDetailSheet";
import { StaffProfileFilters } from "./StaffProfileFilters";
import { StaffProfileTable } from "./StaffProfileTable";
import { CreateStaffAccountDialog } from "./CreateStaffAccountDialog";

export function StaffProfileManagement({
  role,
  embedded = false,
}: {
  role?: import("@/lib/domain/clinicRoles").StaffRole;
  embedded?: boolean;
} = {}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  // `?accountId=` (từ màn Tài khoản) chỉ đọc một lần để mở sẵn form tạo.
  const [initialAccountId] = useState(
    () => searchParams.get("accountId") ?? "",
  );
  const [createOpen, setCreateOpen] = useState(initialAccountId !== "");
  const [accountOpen, setAccountOpen] = useState(false);
  const [sheet, setSheet] = useState<{ id: string; edit: boolean } | null>(
    null,
  );
  const [accountTarget, setAccountTarget] = useState<{
    item: StaffProfileListItem;
    deactivate: boolean;
  } | null>(null);
  const [accountStatuses, setAccountStatuses] = useState<
    Record<string, StaffAccountStatus>
  >({});
  const [accountReload, setAccountReload] = useState(0);
  const list = useStaffProfileList(role);

  useEffect(() => {
    const controller = new AbortController();
    void listStaffAccountStatuses(controller.signal).then((statuses) => {
      if (!controller.signal.aborted) setAccountStatuses(statuses);
    });
    return () => controller.abort();
  }, [accountReload, list.data]);

  useEffect(() => {
    // Bỏ tham số khỏi URL để F5 không mở lại form.
    if (initialAccountId) router.replace(pathname);
  }, [initialAccountId, pathname, router]);

  const { filters } = list;
  const filtered =
    filters.q !== "" ||
    filters.role !== "" ||
    filters.isPublic !== "" ||
    filters.status !== "ACTIVE";

  const showPublicColumn = !role || role === "ORTHOPEDIC_DOCTOR";
  const headerActions = (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" onClick={() => setAccountOpen(true)}>
        Cấp tài khoản nhân viên
      </Button>
      <Button onClick={() => setCreateOpen(true)}>Tạo hồ sơ</Button>
    </div>
  );

  return (
    <>
      {embedded ? (
        <div className="mb-4 flex flex-wrap justify-end gap-2">
          {headerActions}
        </div>
      ) : (
        <PageHeader
          title="Hồ sơ nhân viên"
          description={role ? undefined : "Hồ sơ nhân sự nội bộ."}
          actions={headerActions}
        />
      )}
      <StaffProfileFilters
        fixedRole={role}
        search={list.search}
        onSearchChange={list.setSearch}
        filters={filters}
        onFilterChange={list.setFilter}
      />
      <StaffProfileTable
        items={list.data?.items ?? []}
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
        filtered={filtered}
        showPublicColumn={showPublicColumn}
        accountStatuses={accountStatuses}
        onView={(id) => setSheet({ id, edit: false })}
        onEdit={(id) => setSheet({ id, edit: true })}
        onToggleAccount={(item, deactivate) =>
          setAccountTarget({ item, deactivate })
        }
      />
      {!list.loading && !list.error && list.data ? (
        <TablePagination
          page={list.page}
          totalPages={list.data.totalPages}
          totalItems={list.data.totalItems}
          onPageChange={list.setPage}
        />
      ) : null}
      <StaffProfileCreateDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        role={role}
        initialAccountId={initialAccountId || undefined}
        onCreated={list.reload}
      />
      <CreateStaffAccountDialog
        open={accountOpen}
        onOpenChange={setAccountOpen}
      />
      <StaffProfileDetailSheet
        profileId={sheet?.id ?? null}
        startInEditMode={sheet?.edit ?? false}
        onClose={() => setSheet(null)}
        onChanged={list.reload}
      />
      <ConfirmActionDialog
        open={accountTarget !== null}
        onOpenChange={(open) => {
          if (!open) setAccountTarget(null);
        }}
        title={
          accountTarget?.deactivate
            ? "Vô hiệu hóa tài khoản nhân viên?"
            : "Kích hoạt lại tài khoản nhân viên?"
        }
        description={
          accountTarget
            ? accountTarget.deactivate
              ? `Tài khoản "${accountTarget.item.username}" (${accountTarget.item.displayName}) sẽ bị khóa đăng nhập và thu hồi phiên làm việc. Hồ sơ và dữ liệu công việc vẫn được giữ.`
              : `Tài khoản "${accountTarget.item.username}" (${accountTarget.item.displayName}) sẽ được mở khóa để đăng nhập lại.`
            : ""
        }
        confirmLabel={
          accountTarget?.deactivate ? "Vô hiệu hóa" : "Kích hoạt lại"
        }
        pendingLabel="Đang cập nhật..."
        destructive={Boolean(accountTarget?.deactivate)}
        onConfirm={async () => {
          if (!accountTarget) return;
          try {
            if (accountTarget.deactivate) {
              await deactivateStaffAccount(accountTarget.item.accountId);
              notifySuccess("Đã vô hiệu hóa tài khoản nhân viên.");
            } else {
              await activateStaffAccount(accountTarget.item.accountId);
              notifySuccess("Đã kích hoạt lại tài khoản nhân viên.");
            }
            setAccountReload((n) => n + 1);
            list.reload();
          } catch (error) {
            notifyError(error);
            throw error;
          }
        }}
      />
    </>
  );
}
