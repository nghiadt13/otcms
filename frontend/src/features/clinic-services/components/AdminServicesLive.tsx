"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { AdminFormField as Field } from "@/components/admin/AdminFormField";
import { ConfirmActionDialog } from "@/components/admin/ConfirmActionDialog";
import { RemoteDataState } from "@/components/admin/RemoteDataState";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { TablePagination } from "@/components/admin/TablePagination";
import { SEARCH_MAX_LENGTH } from "@/components/admin/SearchField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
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
import {
  listAdminServices,
  saveAdminService,
  setAdminServiceActive,
  type AdminService,
} from "../api/adminServiceApi";
import { ServiceDoctorAssignments } from "./ServiceDoctorAssignments";

import { IndicatorTable } from "./IndicatorTable";
import {
  emptyIndicatorDraft,
  indicatorToDraft,
  indicatorsToRequest,
} from "../schema/serviceFormDraft";
import {
  SERVICE_BUFFER_MAX_MINUTES,
  SERVICE_DESCRIPTION_MAX,
  SERVICE_DURATION_MAX_MINUTES,
  SERVICE_NAME_MAX,
  SERVICE_PATIENT_NOTE_MAX,
  validateIndicators,
  validateServiceBasics,
  type FieldErrorMap,
  type ServiceBasicsErrors,
} from "../schema/serviceFieldRules";
import type { ServiceType, ServiceModality } from "../types/serviceCatalog";
import { APP_MESSAGES } from "@/lib/messages/appMessages";

const PAGE_SIZE = 10;
const currency = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
});

export function AdminServicesLive() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [typeFilter, setTypeFilter] = useState<ServiceType | "all">("all");
  const [page, setPage] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [loadState, setLoadState] = useState<{
    key: string;
    result: PageResponse<AdminService> | null;
    error: string | null;
  }>({ key: "", result: null, error: null });
  const [editing, setEditing] = useState<AdminService | "new" | null>(null);
  const [confirm, setConfirm] = useState<AdminService | null>(null);
  const [assigning, setAssigning] = useState<AdminService | null>(null);
  const [actionError, setActionError] = useState("");
  const requestKey = `${search.trim()}|${status}|${typeFilter}|${page}|${reloadKey}`;
  const loading = loadState.key !== requestKey;
  const result = loading ? null : loadState.result;
  const error = loading ? null : loadState.error;
  const items = result?.items ?? [];
  const totalPages = Math.max(1, result?.totalPages ?? 1);
  const currentPage = Math.min(page, totalPages - 1);
  useEffect(() => {
    const controller = new AbortController();
    listAdminServices(
      {
        q: search.trim(),
        type: typeFilter === "all" ? undefined : typeFilter,
        status:
          status === "all"
            ? undefined
            : status === "active"
              ? "ACTIVE"
              : "DISCONTINUED",
        page,
        size: PAGE_SIZE,
      },
      controller.signal,
    )
      .then((next) => {
        if (controller.signal.aborted) return;
        setLoadState({ key: requestKey, result: next, error: null });
        if (next.totalPages > 0 && page >= next.totalPages)
          setPage(next.totalPages - 1);
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted) return;
        setLoadState({
          key: requestKey,
          result: null,
          error: adminApiMessage(failure),
        });
      });
    return () => controller.abort();
  }, [search, status, typeFilter, page, reloadKey, requestKey]);
  const refresh = () => setReloadKey((value) => value + 1);

  return (
    <>
      <PageHeader
        title="Dịch vụ và giá"
        description="Quản lý giá, thời lượng và khả năng đặt lịch online của dịch vụ."
        actions={
          <Button onClick={() => setEditing("new")}>
            <Plus />
            Thêm dịch vụ
          </Button>
        }
      />
      <div className="mb-4 grid gap-4 sm:grid-cols-[minmax(0,1fr)_14rem_14rem]">
        <Field id="service-search" label="Tên dịch vụ">
          <Input
            id="service-search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
            placeholder="Tìm theo tên dịch vụ"
            maxLength={SEARCH_MAX_LENGTH}
          />
        </Field>
        <Field id="service-type-filter" label="Loại dịch vụ">
          <NativeSelect
            id="service-type-filter"
            className="w-full"
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value as ServiceType | "all");
              setPage(0);
            }}
          >
            <option value="all">Tất cả</option>
            <option value="EXAMINATION">Khám bệnh</option>
            <option value="IMAGING">Chẩn đoán hình ảnh</option>
            <option value="LABORATORY">Xét nghiệm</option>
          </NativeSelect>
        </Field>
        <Field id="service-status" label="Trạng thái">
          <NativeSelect
            id="service-status"
            className="w-full"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(0);
            }}
          >
            <option value="all">Tất cả</option>
            <option value="active">Đang cung cấp</option>
            <option value="inactive">Đã ngừng</option>
          </NativeSelect>
        </Field>
      </div>
      <RemoteDataState loading={loading} error={error} retry={refresh} />
      {result && !loading && !error && (
        <>
          <div className="rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Dịch vụ</TableHead>
                  <TableHead className="text-right">Giá</TableHead>
                  <TableHead>Thời lượng / đệm</TableHead>
                  <TableHead>Đặt online</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead className="text-right">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((service) => (
                  <TableRow key={service.id}>
                    <TableCell className="min-w-48 font-medium">
                      {service.name}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {currency.format(service.price)}
                    </TableCell>
                    <TableCell>
                      {service.durationMinutes} / {service.bufferMinutes} phút
                    </TableCell>
                    <TableCell>
                      {service.onlineBookable ? "Có" : "Không"}
                    </TableCell>
                    <TableCell>
                      <StatusBadge
                        tone={service.active ? "success" : "neutral"}
                      >
                        {service.active ? "Đang cung cấp" : "Đã ngừng"}
                      </StatusBadge>
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setAssigning(service)}
                        >
                          Bác sĩ
                        </Button>
                        {service.active && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setEditing(service)}
                          >
                            Sửa
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setActionError("");
                            setConfirm(service);
                          }}
                        >
                          {service.active ? "Ngừng cung cấp" : "Kích hoạt lại"}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {!items.length && (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="h-24 text-center text-muted-foreground"
                    >
                      Không có dịch vụ phù hợp. Hãy đổi bộ lọc hoặc thêm dịch
                      vụ.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
          <TablePagination
            page={currentPage}
            totalPages={totalPages}
            totalItems={result.totalItems}
            onPageChange={setPage}
          />
        </>
      )}
      {editing && (
        <ServiceEditor
          service={editing === "new" ? undefined : editing}
          close={() => setEditing(null)}
          saved={() => {
            setEditing(null);
            refresh();
          }}
        />
      )}
      {assigning && (
        <ServiceDoctorAssignments
          service={assigning}
          close={() => setAssigning(null)}
        />
      )}
      <ConfirmActionDialog
        open={!!confirm}
        onOpenChange={(open) => {
          if (!open) setConfirm(null);
        }}
        title={
          confirm?.active ? "Ngừng cung cấp dịch vụ?" : "Kích hoạt lại dịch vụ?"
        }
        description={
          <>
            {confirm?.name}.{" "}
            {confirm?.active
              ? "Dịch vụ sẽ không còn được chọn cho lịch mới. Dữ liệu lịch cũ được giữ lại."
              : "Dịch vụ sẽ trở lại danh mục đang cung cấp."}
            {actionError && (
              <span role="alert" className="mt-2 block text-destructive">
                {actionError}
              </span>
            )}
          </>
        }
        confirmLabel={confirm?.active ? "Ngừng cung cấp" : "Kích hoạt lại"}
        pendingLabel="Đang cập nhật..."
        destructive={confirm?.active}
        onConfirm={async () => {
          if (!confirm) return;
          try {
            await setAdminServiceActive(confirm.id, !confirm.active);
            toast.success(
              confirm.active ? APP_MESSAGES["MSG-67"] : APP_MESSAGES["MSG-65"],
            );
            refresh();
          } catch (error) {
            setActionError(adminApiMessage(error));
            throw error;
          }
        }}
      />
    </>
  );
}

export function ServiceEditor({
  service,
  close,
  saved,
}: {
  service?: AdminService;
  close: () => void;
  saved: () => void;
}) {
  const [type, setType] = useState<ServiceType>(service?.type ?? "EXAMINATION");
  const [modality, setModality] = useState<ServiceModality | "">(
    service?.modality ?? "",
  );
  const [patientNote, setPatientNote] = useState(service?.patientNote ?? "");
  const [indicators, setIndicators] = useState(
    (service?.indicators ?? []).map(indicatorToDraft),
  );
  const [indicatorErrors, setIndicatorErrors] = useState<FieldErrorMap>({});
  const [name, setName] = useState(service?.name ?? "");
  const [description, setDescription] = useState(service?.description ?? "");
  const [price, setPrice] = useState(String(service?.price ?? ""));
  const [duration, setDuration] = useState(
    String(service?.durationMinutes ?? 20),
  );
  const [buffer, setBuffer] = useState(String(service?.bufferMinutes ?? 0));
  const [online, setOnline] = useState(service?.onlineBookable ?? false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<ServiceBasicsErrors>({});
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) close();
      }}
    >
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl"
        showCloseButton={!pending}
      >
        <DialogHeader>
          <DialogTitle>{service ? "Sửa dịch vụ" : "Thêm dịch vụ"}</DialogTitle>
          <DialogDescription>
            Giá và thời lượng mới áp dụng cho lịch tạo sau; thông tin lịch cũ
            được giữ nguyên.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            if (pending) return;
            const normalized = name.trim().replace(/\s+/g, " ");
            const basics = validateServiceBasics({
              name,
              price,
              duration,
              buffer,
              description,
              patientNote,
            });
            setFieldErrors(basics);
            if (Object.keys(basics).length) {
              setError("");
              return;
            }
            const errors =
              type === "LABORATORY" ? validateIndicators(indicators) : {};
            setIndicatorErrors(errors);
            if (
              Object.keys(errors).length ||
              (type === "IMAGING" && !modality)
            ) {
              setError(APP_MESSAGES["MSG-66"]);
              return;
            }
            setPending(true);
            setError("");
            try {
              await saveAdminService(service?.id, {
                type,
                modality:
                  type === "IMAGING" ? (modality as ServiceModality) : null,
                patientNote: patientNote.trim() || null,
                indicators:
                  type === "LABORATORY" ? indicatorsToRequest(indicators) : [],
                name: normalized,
                description: description.trim() || null,
                price: Number(price),
                durationMinutes: Number(duration),
                bufferMinutes: Number(buffer),
                onlineBookable: online,
              });
              toast.success(APP_MESSAGES["MSG-65"]);
              saved();
            } catch (failure) {
              setError(adminApiMessage(failure));
            } finally {
              setPending(false);
            }
          }}
        >
          <fieldset disabled={pending} className="space-y-4">
            <Field id="live-service-type" label="Loại dịch vụ *">
              <NativeSelect
                id="live-service-type"
                disabled={!!service}
                value={type}
                onChange={(e) => {
                  const next = e.target.value as ServiceType;
                  setType(next);
                  setIndicatorErrors({});
                  setError("");
                  if (next === "LABORATORY" && !indicators.length)
                    setIndicators([emptyIndicatorDraft()]);
                }}
              >
                <option value="EXAMINATION">Khám bệnh</option>
                <option value="IMAGING">Chẩn đoán hình ảnh</option>
                <option value="LABORATORY">Xét nghiệm</option>
              </NativeSelect>
            </Field>
            {type === "IMAGING" && (
              <Field id="live-service-modality" label="Phương thức chụp *">
                <NativeSelect
                  id="live-service-modality"
                  required
                  value={modality}
                  onChange={(e) =>
                    setModality(e.target.value as ServiceModality)
                  }
                >
                  <option value="">Chọn phương thức</option>
                  <option value="XRAY">X-quang</option>
                  <option value="ULTRASOUND">Siêu âm</option>
                  <option value="CT">CT</option>
                  <option value="MRI">MRI</option>
                </NativeSelect>
              </Field>
            )}
            {type === "LABORATORY" && (
              <section className="space-y-2" aria-label="Chỉ số xét nghiệm">
                <h3 className="text-sm font-medium">Chỉ số xét nghiệm *</h3>
                <p className="text-sm text-muted-foreground">
                  Ít nhất một chỉ số. Giá trị từ phải nhỏ hơn giá trị đến; thay
                  đổi chỉ áp dụng cho chỉ định tạo sau.
                </p>
                <IndicatorTable
                  rows={indicators}
                  onChange={setIndicators}
                  errors={indicatorErrors}
                  disabled={pending}
                />
              </section>
            )}
            <Field
              id="live-service-patient-note"
              label="Lưu ý cho bệnh nhân"
              error={fieldErrors.patientNote}
            >
              <Textarea
                id="live-service-patient-note"
                maxLength={SERVICE_PATIENT_NOTE_MAX}
                value={patientNote}
                onChange={(e) => setPatientNote(e.target.value)}
              />
            </Field>
            <Field
              id="live-service-name"
              label="Tên dịch vụ *"
              error={fieldErrors.name}
            >
              <Input
                id="live-service-name"
                required
                minLength={2}
                maxLength={SERVICE_NAME_MAX}
                aria-invalid={Boolean(fieldErrors.name)}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
            <Field
              id="live-service-description"
              label="Mô tả"
              error={fieldErrors.description}
            >
              <Textarea
                id="live-service-description"
                maxLength={SERVICE_DESCRIPTION_MAX}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </Field>
            <Field
              id="live-service-price"
              label="Giá (VND) *"
              hint="Số nguyên đồng, lớn hơn 0 (ví dụ 250000)."
              error={fieldErrors.price}
            >
              <Input
                id="live-service-price"
                inputMode="numeric"
                aria-invalid={Boolean(fieldErrors.price)}
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
              />
            </Field>
            {!!service && type !== "EXAMINATION" && (
              <p className="text-sm text-muted-foreground">
                Thời lượng và thời gian đệm của dịch vụ cận lâm sàng được giữ
                theo cấu hình hiện tại.
              </p>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                id="live-service-duration"
                label="Thời lượng (phút) *"
                error={fieldErrors.duration}
              >
                <Input
                  id="live-service-duration"
                  disabled={!!service && type !== "EXAMINATION"}
                  type="number"
                  min="1"
                  max={SERVICE_DURATION_MAX_MINUTES}
                  step="1"
                  required
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                />
              </Field>
              <Field
                id="live-service-buffer"
                label="Thời gian đệm (phút) *"
                hint="Khoảng trống sau mỗi lịch để chuẩn bị lượt tiếp theo."
                error={fieldErrors.buffer}
              >
                <Input
                  id="live-service-buffer"
                  disabled={!!service && type !== "EXAMINATION"}
                  type="number"
                  min="0"
                  max={SERVICE_BUFFER_MAX_MINUTES}
                  step="1"
                  required
                  value={buffer}
                  onChange={(e) => setBuffer(e.target.value)}
                />
              </Field>
            </div>
            <Field id="live-service-online" label="Cho phép đặt lịch online">
              <NativeSelect
                id="live-service-online"
                value={String(online)}
                onChange={(e) => setOnline(e.target.value === "true")}
              >
                <option value="false">Không</option>
                <option value="true">Có</option>
              </NativeSelect>
            </Field>
          </fieldset>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={close}
            >
              Hủy
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Đang lưu..." : "Lưu dịch vụ"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
