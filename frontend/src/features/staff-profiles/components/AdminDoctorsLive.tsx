"use client";

import { useEffect, useState } from "react";
import { Ban, Eye, Pencil, Plus, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/PageHeader";
import { AdminFormField as Field } from "@/components/admin/AdminFormField";
import { ConfirmActionDialog } from "@/components/admin/ConfirmActionDialog";
import { DetailList } from "@/components/admin/DetailList";
import { RemoteDataState } from "@/components/admin/RemoteDataState";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { TableFrame } from "@/components/admin/TableFrame";
import { TablePagination } from "@/components/admin/TablePagination";
import { TableStateRows } from "@/components/admin/TableStateRows";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { adminApiMessage } from "@/lib/api/adminApiMessage";
import type { PageResponse } from "@/lib/api/pagination";
import { useAdminRemoteData } from "@/hooks/useAdminRemoteData";
import type { AdminDoctor } from "@/lib/domain/adminDoctor";
import {
  searchAdminDoctors,
  listDoctorAccounts,
  saveDoctorDirectory,
  saveDoctorProfile,
  type DoctorProfileInput,
} from "../api/adminDoctorApi";
import {
  activateStaffAccount,
  deactivateStaffAccount,
  listStaffAccountStatuses,
  type StaffAccountStatus,
} from "../api/staffAccountApi";
import {
  validateAdminDoctorDraft,
  type AdminDoctorFieldErrors,
} from "../schema/adminDoctorFieldRules";
import {
  BIOGRAPHY_MAX,
  CONSULTATION_MAX,
  CONTACT_MAX,
  NAME_MAX,
  QUALIFICATIONS_MAX,
  SPECIALTIES_MAX,
} from "../schema/staffProfileFieldRules";

const loadAccounts = (signal: AbortSignal) => listDoctorAccounts(signal);
const PAGE_SIZE = 10;
// Giới hạn từng ô, dùng chung với form nhân viên và BE.
const FIELD_MAX: Record<keyof DoctorProfileInput, number> = {
  fullName: NAME_MAX,
  photoUrl: 2048,
  workContact: CONTACT_MAX,
  specialties: SPECIALTIES_MAX,
  qualifications: QUALIFICATIONS_MAX,
  biography: BIOGRAPHY_MAX,
  consultationInformation: CONSULTATION_MAX,
};
const empty: DoctorProfileInput = {
  fullName: "",
  photoUrl: "",
  workContact: "",
  specialties: "",
  qualifications: "",
  biography: "",
  consultationInformation: "",
};

export function AdminDoctorsLive({
  embedded = false,
}: {
  embedded?: boolean;
} = {}) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(0);
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    page: PageResponse<AdminDoctor>;
  } | null>(null);
  const [failure, setFailure] = useState<{
    key: string;
    message: string;
  } | null>(null);
  const [viewing, setViewing] = useState<AdminDoctor | null>(null);
  const [editing, setEditing] = useState<AdminDoctor | "new" | null>(null);
  const [directoryTarget, setDirectoryTarget] = useState<AdminDoctor | null>(
    null,
  );
  const [accountStatuses, setAccountStatuses] = useState<
    Record<string, StaffAccountStatus>
  >({});
  const requestKey = JSON.stringify([search.trim(), status, page, reload]);
  const currentResult = result?.key === requestKey ? result.page : null;
  const currentError = failure?.key === requestKey ? failure.message : null;
  const loading = !currentResult && !currentError;
  const items = currentResult?.items ?? [];
  const totalPages = currentResult?.totalPages ?? 0;
  const currentPage = currentResult?.page ?? page;

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      searchAdminDoctors(
        {
          q: search.trim() || undefined,
          active: status === "all" ? undefined : status === "active",
          page,
          size: PAGE_SIZE,
        },
        controller.signal,
      ),
      listStaffAccountStatuses(controller.signal),
    ])
      .then(([response, statuses]) => {
        if (controller.signal.aborted) return;
        setResult({ key: requestKey, page: response });
        setAccountStatuses(statuses);
        setFailure(null);
        if (response.totalPages > 0 && page >= response.totalPages)
          setPage(response.totalPages - 1);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setFailure({ key: requestKey, message: adminApiMessage(cause) });
      });
    return () => controller.abort();
  }, [page, requestKey, search, status]);
  const createAction = (
    <Button onClick={() => setEditing("new")}>
      <Plus />
      Tạo hồ sơ bác sĩ
    </Button>
  );

  return (
    <>
      {embedded ? (
        <div className="mb-4 flex flex-wrap justify-end gap-2">
          {createAction}
        </div>
      ) : (
        <PageHeader title="Hồ sơ bác sĩ" actions={createAction} />
      )}
      <div className="mb-4 grid gap-4 sm:grid-cols-[1fr_14rem]">
        <Field id="doctor-search" label="Tìm bác sĩ">
          <Input
            id="doctor-search"
            placeholder="Tên, chuyên khoa hoặc liên hệ"
            maxLength={100}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
          />
        </Field>
        <Field id="doctor-status" label="Danh mục">
          <NativeSelect
            id="doctor-status"
            className="w-full"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(0);
            }}
          >
            <option value="all">Tất cả</option>
            <option value="active">Đang hoạt động</option>
            <option value="inactive">Đã gỡ khỏi danh mục</option>
          </NativeSelect>
        </Field>
      </div>
      <TableFrame>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Bác sĩ / chuyên khoa</TableHead>
              <TableHead>Liên hệ công việc</TableHead>
              <TableHead>Công khai</TableHead>
              <TableHead>Nhận lịch mới</TableHead>
              <TableHead>Tài khoản</TableHead>
              <TableHead className="text-right">Thao tác</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableStateRows
              colSpan={6}
              loading={loading}
              error={currentError}
              empty={!loading && !currentError && items.length === 0}
              onRetry={() => setReload((value) => value + 1)}
              emptyText="Không tìm thấy hồ sơ bác sĩ. Hãy đổi bộ lọc hoặc tạo hồ sơ."
            />
            {!loading && !currentError
              ? items.map((d) => {
                  const accountInactive =
                    accountStatuses[d.accountId] === "INACTIVE";
                  const isDeactivated = accountInactive || !d.inActiveDirectory;
                  return (
                    <TableRow key={d.doctorProfileId}>
                      <TableCell className="min-w-48">
                        <p className="font-medium">{d.fullName}</p>
                        <p className="text-xs text-muted-foreground">
                          {d.specialties || "Chưa cập nhật chuyên khoa"}
                        </p>
                        {!d.inActiveDirectory && (
                          <StatusBadge tone="neutral">
                            Đã gỡ khỏi danh mục
                          </StatusBadge>
                        )}
                      </TableCell>
                      <TableCell>{d.workContact || "—"}</TableCell>
                      <TableCell>
                        {d.publiclyVisible && d.inActiveDirectory
                          ? "Có"
                          : "Không"}
                      </TableCell>
                      <TableCell>
                        <StatusBadge
                          tone={
                            d.acceptingNewBookings && d.inActiveDirectory
                              ? "success"
                              : "neutral"
                          }
                        >
                          {d.acceptingNewBookings && d.inActiveDirectory
                            ? "Đang nhận"
                            : "Tạm dừng"}
                        </StatusBadge>
                      </TableCell>
                      <TableCell>
                        <StatusBadge
                          tone={accountInactive ? "neutral" : "success"}
                        >
                          {accountInactive ? "Vô hiệu hóa" : "Đang hoạt động"}
                        </StatusBadge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setViewing(d)}
                          >
                            <Eye aria-hidden="true" />
                            Xem
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setEditing(d)}
                          >
                            <Pencil aria-hidden="true" />
                            Sửa
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className={
                              !isDeactivated
                                ? "text-destructive hover:bg-destructive/10 hover:text-destructive"
                                : undefined
                            }
                            onClick={() => setDirectoryTarget(d)}
                          >
                            {!isDeactivated ? (
                              <>
                                <Ban aria-hidden="true" />
                                Vô hiệu hóa
                              </>
                            ) : (
                              <>
                                <RotateCcw aria-hidden="true" />
                                Kích hoạt lại
                              </>
                            )}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              : null}
          </TableBody>
        </Table>
      </TableFrame>
      {!loading && !currentError && currentResult ? (
        <TablePagination
          page={currentPage}
          totalPages={totalPages}
          totalItems={currentResult.totalItems}
          onPageChange={setPage}
        />
      ) : null}
      {viewing && (
        <DoctorDetailDialog
          doctor={viewing}
          onClose={() => setViewing(null)}
          onEdit={() => {
            const target = viewing;
            setViewing(null);
            setEditing(target);
          }}
        />
      )}
      {editing && (
        <DoctorEditor
          doctor={editing === "new" ? undefined : editing}
          close={() => setEditing(null)}
          saved={() => {
            setEditing(null);
            setResult(null);
            setReload((value) => value + 1);
          }}
        />
      )}
      <ConfirmActionDialog
        open={directoryTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDirectoryTarget(null);
        }}
        title={
          directoryTarget &&
          accountStatuses[directoryTarget.accountId] !== "INACTIVE" &&
          directoryTarget.inActiveDirectory
            ? "Vô hiệu hóa bác sĩ?"
            : "Kích hoạt lại bác sĩ?"
        }
        description={
          directoryTarget &&
          accountStatuses[directoryTarget.accountId] !== "INACTIVE" &&
          directoryTarget.inActiveDirectory
            ? "Tài khoản sẽ bị khóa đăng nhập, thu hồi phiên làm việc, đồng thời ẩn khỏi trang công khai và ngừng nhận lịch mới. Lịch hẹn và bệnh án vẫn được giữ."
            : "Tài khoản sẽ được mở khóa đăng nhập, đồng thời bật lại hiển thị công khai và nhận lịch mới."
        }
        confirmLabel={
          directoryTarget &&
          accountStatuses[directoryTarget.accountId] !== "INACTIVE" &&
          directoryTarget.inActiveDirectory
            ? "Vô hiệu hóa"
            : "Kích hoạt lại"
        }
        pendingLabel="Đang cập nhật..."
        destructive={Boolean(
          directoryTarget &&
          accountStatuses[directoryTarget.accountId] !== "INACTIVE" &&
          directoryTarget.inActiveDirectory,
        )}
        onConfirm={async () => {
          if (!directoryTarget) return;
          const accountInactive =
            accountStatuses[directoryTarget.accountId] === "INACTIVE";
          const willDeactivate =
            !accountInactive && directoryTarget.inActiveDirectory;
          try {
            if (willDeactivate) {
              if (directoryTarget.accountId) {
                await deactivateStaffAccount(directoryTarget.accountId);
              }
              await saveDoctorDirectory(directoryTarget, {
                inActiveDirectory: false,
                publiclyVisible: false,
                acceptingNewBookings: false,
              });
              toast.success("Đã vô hiệu hóa tài khoản và ẩn hồ sơ bác sĩ.");
            } else {
              if (accountInactive && directoryTarget.accountId) {
                await activateStaffAccount(directoryTarget.accountId);
              }
              await saveDoctorDirectory(directoryTarget, {
                inActiveDirectory: true,
                publiclyVisible: true,
                acceptingNewBookings: true,
              });
              toast.success(
                "Đã kích hoạt lại tài khoản, hiển thị công khai và nhận lịch mới.",
              );
            }
            setResult(null);
            setReload((value) => value + 1);
          } catch (failure) {
            toast.error(adminApiMessage(failure));
            throw failure;
          }
        }}
      />
    </>
  );
}

function DoctorEditor({
  doctor,
  close,
  saved,
}: {
  doctor?: AdminDoctor;
  close: () => void;
  saved: () => void;
}) {
  const accounts = useAdminRemoteData(doctor ? noAccounts : loadAccounts);
  const [accountId, setAccountId] = useState("");
  const [draft, setDraft] = useState<DoctorProfileInput>(doctor ?? empty);
  const [directory, setDirectory] = useState({
    publiclyVisible: doctor?.publiclyVisible ?? false,
    acceptingNewBookings: doctor?.acceptingNewBookings ?? false,
    inActiveDirectory: doctor?.inActiveDirectory ?? true,
  });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<AdminDoctorFieldErrors>({});
  const [profileSaved, setProfileSaved] = useState(false);
  const change = (key: keyof DoctorProfileInput, value: string) => {
    setDraft({ ...draft, [key]: value });
    setFieldErrors((current) => ({ ...current, [key]: undefined }));
  };
  const input = (
    key: keyof DoctorProfileInput,
    label: string,
    required = false,
    multiline = false,
  ) => (
    <Field
      id={`doctor-${key}`}
      label={`${label}${required ? " *" : ""}`}
      key={key}
      error={fieldErrors[key]}
    >
      {multiline ? (
        <Textarea
          id={`doctor-${key}`}
          maxLength={FIELD_MAX[key]}
          value={draft[key] ?? ""}
          aria-invalid={fieldErrors[key] ? true : undefined}
          onChange={(e) => change(key, e.target.value)}
        />
      ) : (
        <Input
          id={`doctor-${key}`}
          required={required}
          maxLength={FIELD_MAX[key]}
          value={draft[key] ?? ""}
          aria-invalid={fieldErrors[key] ? true : undefined}
          onChange={(e) => change(key, e.target.value)}
        />
      )}
    </Field>
  );
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) close();
      }}
    >
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl"
        showCloseButton={!pending}
      >
        <DialogHeader>
          <DialogTitle>
            {doctor ? "Hồ sơ bác sĩ" : "Tạo hồ sơ bác sĩ"}
          </DialogTitle>
          <DialogDescription>
            {doctor
              ? "Cập nhật thông tin chuyên môn và việc nhận lịch mới."
              : "Liên kết với một tài khoản bác sĩ đã có. Hồ sơ mới chưa công khai và chưa nhận lịch."}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (pending) return;
            if (!doctor && !accountId) {
              setError("Chọn tài khoản bác sĩ.");
              return;
            }
            // Giá trị giữ nguyên so với hồ sơ đang lưu thì không bắt sửa (ảnh tải lên, liên hệ cũ).
            const found = validateAdminDoctorDraft(draft, doctor);
            setFieldErrors(found);
            if (Object.keys(found).length > 0) {
              setError("Kiểm tra lại các ô được đánh dấu lỗi.");
              return;
            }
            setPending(true);
            setError("");
            setProfileSaved(false);
            try {
              // Explicit projection: accountId and directory flags never leak into PUT.
              const body = Object.fromEntries(
                Object.keys(empty).map((key) => [
                  key,
                  draft[key as keyof DoctorProfileInput]?.trim() ?? "",
                ]),
              ) as DoctorProfileInput;
              const updated = await saveDoctorProfile(
                doctor?.doctorProfileId,
                accountId,
                body,
              );
              setProfileSaved(true);
              if (
                doctor &&
                (doctor.publiclyVisible !== directory.publiclyVisible ||
                  doctor.acceptingNewBookings !==
                    directory.acceptingNewBookings ||
                  doctor.inActiveDirectory !== directory.inActiveDirectory)
              )
                await saveDoctorDirectory(updated, directory);
              toast.success("Đã lưu hồ sơ bác sĩ.");
              saved();
            } catch (failure) {
              setError(adminApiMessage(failure));
            } finally {
              setPending(false);
            }
          }}
        >
          <fieldset disabled={pending} className="space-y-4">
            {!doctor && (
              <>
                <RemoteDataState
                  loading={accounts.loading}
                  error={accounts.error}
                  retry={accounts.refresh}
                />
                <Field id="doctor-account" label="Tài khoản bác sĩ *">
                  <NativeSelect
                    id="doctor-account"
                    className="w-full"
                    required
                    value={accountId}
                    onChange={(e) => {
                      setAccountId(e.target.value);
                      const a = accounts.data?.find(
                        (a) => a.accountId === e.target.value,
                      );
                      if (a) setDraft({ ...draft, fullName: a.fullName ?? "" });
                    }}
                  >
                    <option value="">Chọn tài khoản chưa có hồ sơ</option>
                    {accounts.data?.map((a) => (
                      <option key={a.accountId} value={a.accountId}>
                        {a.fullName || a.username} · {a.username}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
                {accounts.data?.length === 0 && (
                  <p className="text-sm text-muted-foreground">
                    Chưa có tài khoản bác sĩ đang hoạt động chưa liên kết hồ sơ.
                  </p>
                )}
              </>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              {input("fullName", "Họ tên", true)}
              {input("workContact", "Liên hệ công việc")}
            </div>
            {input("photoUrl", "Đường dẫn ảnh đại diện")}
            <div className="grid gap-4 sm:grid-cols-2">
              {input("specialties", "Chuyên khoa")}
              {input("qualifications", "Trình độ")}
            </div>
            {input("biography", "Tiểu sử", false, true)}
            {input("consultationInformation", "Thông tin khám", false, true)}
            {doctor && (
              <div className="grid gap-4 border-t pt-4 sm:grid-cols-3">
                <Field id="doctor-directory-active" label="Trạng thái danh mục">
                  <NativeSelect
                    id="doctor-directory-active"
                    value={String(directory.inActiveDirectory)}
                    onChange={(e) => {
                      const active = e.target.value === "true";
                      setDirectory((cur) => ({
                        ...cur,
                        inActiveDirectory: active,
                        publiclyVisible: active ? cur.publiclyVisible : false,
                        acceptingNewBookings: active
                          ? cur.acceptingNewBookings
                          : false,
                      }));
                    }}
                  >
                    <option value="true">Đang hoạt động</option>
                    <option value="false">Vô hiệu hóa</option>
                  </NativeSelect>
                </Field>
                <Field id="doctor-public" label="Hiển thị công khai">
                  <NativeSelect
                    id="doctor-public"
                    disabled={!directory.inActiveDirectory}
                    value={String(directory.publiclyVisible)}
                    onChange={(e) =>
                      setDirectory({
                        ...directory,
                        publiclyVisible: e.target.value === "true",
                      })
                    }
                  >
                    <option value="false">Không</option>
                    <option value="true">Có</option>
                  </NativeSelect>
                </Field>
                <Field
                  id="doctor-booking"
                  label="Nhận lịch mới"
                  hint="Bác sĩ cần có ca trực và được phân công dịch vụ để có giờ trống."
                >
                  <NativeSelect
                    id="doctor-booking"
                    disabled={!directory.inActiveDirectory}
                    value={String(directory.acceptingNewBookings)}
                    onChange={(e) =>
                      setDirectory({
                        ...directory,
                        acceptingNewBookings: e.target.value === "true",
                      })
                    }
                  >
                    <option value="false">Tạm dừng</option>
                    <option value="true">Đang nhận</option>
                  </NativeSelect>
                </Field>
              </div>
            )}
          </fieldset>
          {error && (
            <div role="alert" className="text-sm text-destructive">
              {profileSaved && (
                <p>
                  Thông tin hồ sơ đã lưu; trạng thái công khai / nhận lịch chưa
                  cập nhật.
                </p>
              )}
              <p>{error}</p>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={close}
            >
              Đóng
            </Button>
            <Button
              type="submit"
              disabled={
                pending ||
                (!doctor && (!accounts.data?.length || accounts.loading))
              }
            >
              {pending ? "Đang lưu..." : "Lưu hồ sơ"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
const noAccounts = async () => [];

function DoctorDetailDialog({
  doctor,
  onClose,
  onEdit,
}: {
  doctor: AdminDoctor;
  onClose: () => void;
  onEdit: () => void;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{doctor.fullName}</DialogTitle>
          <DialogDescription>
            Thông tin chi tiết hồ sơ bác sĩ.
          </DialogDescription>
        </DialogHeader>
        <DetailList
          items={[
            { label: "Liên hệ công việc", value: doctor.workContact || "—" },
            { label: "Chuyên khoa", value: doctor.specialties || "—" },
            { label: "Trình độ", value: doctor.qualifications || "—" },
            { label: "Tiểu sử", value: doctor.biography || "—" },
            {
              label: "Thông tin khám",
              value: doctor.consultationInformation || "—",
            },
            {
              label: "Trạng thái danh mục",
              value: doctor.inActiveDirectory
                ? "Đang hoạt động"
                : "Vô hiệu hóa",
            },
            {
              label: "Hiển thị công khai",
              value:
                doctor.publiclyVisible && doctor.inActiveDirectory
                  ? "Có"
                  : "Không",
            },
            {
              label: "Nhận lịch mới",
              value:
                doctor.acceptingNewBookings && doctor.inActiveDirectory
                  ? "Đang nhận"
                  : "Tạm dừng",
            },
          ]}
        />
        <div className="flex justify-end gap-2 border-t pt-4">
          <Button type="button" variant="outline" onClick={onClose}>
            Đóng
          </Button>
          <Button type="button" onClick={onEdit}>
            <Pencil aria-hidden="true" />
            Sửa
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
