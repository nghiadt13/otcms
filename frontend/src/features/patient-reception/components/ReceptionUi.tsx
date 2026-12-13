"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "cn";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TableFrame } from "@/components/admin/TableFrame";
import { StatusBadge, type StatusTone } from "@/components/admin/StatusBadge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useReception } from "./ReceptionProvider";

export const money = (value: number) =>
  new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(
    value,
  );
const WITH_OFFSET = /T.*(Z|[+-]\d{2}:?\d{2})$/i;
const clinicParts = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Ho_Chi_Minh",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
/**
 * The backend sends absolute instants (e.g. "...T07:15:00Z"). Re-express them in
 * clinic time as "YYYY-MM-DDTHH:mm"; strings without an offset stay as written.
 */
export function clinicLocal(value: string) {
  if (!WITH_OFFSET.test(value)) return value;
  const at = new Date(value);
  if (Number.isNaN(at.getTime())) return value;
  const p = Object.fromEntries(
    clinicParts.formatToParts(at).map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
export const dateText = (value: string) =>
  clinicLocal(value).slice(0, 10).split("-").reverse().join("/");
export const timeText = (value: string) =>
  `${clinicLocal(value).slice(11, 16)} · ${dateText(value)}`;
const labels: Record<string, [string, StatusTone]> = {
  booked: ["Đã đặt lịch", "info"],
  "checked-in": ["Đã tiếp nhận", "success"],
  cancelled: ["Đã hủy", "neutral"],
  "no-show": ["Không đến", "warning"],
  pending: ["Chờ thanh toán", "warning"],
  paid: ["Đã thanh toán", "success"],
  results: ["Đã có kết quả", "success"],
  waiting: ["Đang chờ", "info"],
  serving: ["Đang phục vụ", "success"],
  called: ["Đang gọi", "warning"],
  absent: ["Vắng mặt", "warning"],
  done: ["Đã xong", "neutral"],
  closed: ["Đã đóng", "neutral"],
  examining: ["Đang khám", "success"],
  awaiting: ["Chờ kết luận", "warning"],
  completed: ["Đã hoàn thành", "success"],
  incomplete: ["Chưa kết luận · quá hạn", "neutral"],
  left: ["Đã rời phòng khám", "neutral"],
};
export function Status({ value }: { value: string }) {
  const [label, tone] = labels[value] ?? [value, "neutral"];
  return <StatusBadge tone={tone}>{label}</StatusBadge>;
}
export function Field({
  label,
  children,
  error,
  hint,
}: {
  label: string;
  children: (id: string) => ReactNode;
  error?: string;
  hint?: string;
}) {
  const id = useId();
  return (
    <div className="min-w-0 space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children(id)}
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
/** Lý do đổi bác sĩ, đổi phòng, trả hàng chờ: BE giới hạn 500 ký tự. */
export const REASON_MAX_LENGTH = 500;

/** Giới hạn độ dài ô tìm kiếm (tên, SĐT, mã hồ sơ): chuỗi dài hơn không có nghĩa khi tìm. */
export const SEARCH_MAX_LENGTH = 100;

export function TextField({
  label,
  value,
  onChange,
  type = "text",
  error,
  disabled,
  required,
  max,
  min,
  maxLength,
  hint,
  autoComplete,
  placeholder,
  inputClassName,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  error?: string;
  disabled?: boolean;
  required?: boolean;
  min?: string;
  max?: string;
  maxLength?: number;
  hint?: string;
  autoComplete?: string;
  placeholder?: string;
  inputClassName?: string;
}) {
  return (
    <Field label={label} error={error} hint={hint}>
      {(id) => (
        <Input
          id={id}
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          required={required}
          aria-invalid={!!error}
          aria-describedby={
            [hint ? `${id}-hint` : undefined, error ? `${id}-error` : undefined]
              .filter(Boolean)
              .join(" ") || undefined
          }
          min={min}
          max={max}
          maxLength={maxLength}
          autoComplete={autoComplete}
          placeholder={placeholder}
          className={cn("w-full", inputClassName)}
        />
      )}
    </Field>
  );
}
export function SelectField({
  label,
  value,
  onChange,
  options,
  disabled,
  error,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  disabled?: boolean;
  error?: string;
}) {
  return (
    <Field label={label} error={error}>
      {(id) => (
        <NativeSelect
          id={id}
          className="w-full"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
        >
          {options.map((o) => (
            <NativeSelectOption key={o.value} value={o.value}>
              {o.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      )}
    </Field>
  );
}
export function FormModal({
  title,
  description,
  onClose,
  children,
  wide,
  busy = false,
}: {
  title: string;
  description: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
  busy?: boolean;
}) {
  const { pending: contextPending } = useReception();
  const pending = busy || contextPending;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <DialogContent
        className={`max-h-[calc(100dvh-2rem)] overflow-y-auto ${wide ? "sm:max-w-2xl" : "sm:max-w-lg"}`}
        showCloseButton={!pending}
      >
        <DialogHeader>
          <DialogTitle className="pr-8 text-lg font-semibold">
            {title}
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}
export function FormActions({
  onClose,
  label = "Lưu",
  disabled,
}: {
  onClose: () => void;
  label?: string;
  disabled?: boolean;
}) {
  const { pending } = useReception();
  return (
    <div className="flex flex-col-reverse justify-end gap-2 border-t pt-4 sm:flex-row">
      <Button
        variant="outline"
        type="button"
        disabled={pending}
        onClick={onClose}
      >
        Hủy
      </Button>
      <Button type="submit" disabled={pending || disabled}>
        {pending ? "Đang xử lý..." : label}
      </Button>
    </div>
  );
}
export function DataTable({
  headers,
  rows,
  empty = "Chưa có mục phù hợp. Hãy thay đổi bộ lọc hoặc thử lại.",
  label = "Danh sách",
}: {
  headers: string[];
  rows: { id: string; cells: ReactNode[] }[];
  empty?: string;
  label?: string;
}) {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(rows.length / 8)),
    current = Math.min(page, pages - 1);
  return (
    <div>
      <TableFrame>
        <Table aria-label={label}>
          <TableHeader>
            <TableRow>
              {headers.map((h) => (
                <TableHead key={h} className="whitespace-nowrap">
                  {h}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length ? (
              rows.slice(current * 8, (current + 1) * 8).map((row) => (
                <TableRow key={row.id}>
                  {row.cells.map((cell, i) => (
                    <TableCell key={i}>{cell}</TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell
                  colSpan={headers.length}
                  className="h-32 text-center text-muted-foreground"
                >
                  {empty}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableFrame>
      <nav
        aria-label="Phân trang"
        className="mt-3 flex flex-wrap items-center justify-between gap-3 px-1 text-sm"
      >
        <p className="text-muted-foreground tabular-nums">
          {rows.length
            ? `${current * 8 + 1}–${Math.min((current + 1) * 8, rows.length)} / ${rows.length} · Trang ${current + 1}/${pages}`
            : "0 mục"}
        </p>
        {pages > 1 && (
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={current === 0}
              onClick={() => setPage(current - 1)}
            >
              <ChevronLeft data-icon="inline-start" />
              Trước
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={current === pages - 1}
              onClick={() => setPage(current + 1)}
            >
              Sau
              <ChevronRight data-icon="inline-end" />
            </Button>
          </div>
        )}
      </nav>
    </div>
  );
}
export function PatientName({
  name,
  code,
  secondary,
}: {
  name: string;
  code: string;
  secondary?: string;
}) {
  return (
    <div className="min-w-36">
      <span className="font-medium">{name}</span>
      <p className="mt-1 text-xs text-muted-foreground">
        {code}
        {secondary ? ` · ${secondary}` : ""}
      </p>
    </div>
  );
}
export function RouteLink({
  href,
  children,
  size = "sm",
}: {
  href: string;
  children: ReactNode;
  size?: "default" | "sm";
}) {
  return (
    <Link href={href} className={buttonVariants({ variant: "outline", size })}>
      {children}
    </Link>
  );
}
export function DataLoading() {
  return (
    <div aria-label="Đang tải dữ liệu" role="status" className="space-y-4">
      <Skeleton className="h-10 w-full" />
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-16 w-full" />
      ))}
    </div>
  );
}
export function InfoRow({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-1 border-b py-3 last:border-0 sm:grid-cols-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="break-words font-medium sm:col-span-2">{children}</dd>
    </div>
  );
}
