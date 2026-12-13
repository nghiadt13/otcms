"use client";

import Link from "next/link";
import { Fragment } from "react";
import { Stethoscope } from "lucide-react";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { buttonVariants } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  formatDate,
  formatDateTime,
  formatTime,
} from "@/lib/format/formatDate";
import { doctorVisitHref } from "@/lib/routes/doctorRoutes";
import { cn } from "@/lib/utils";
import {
  TODAY_GROUP_LABELS,
  TODAY_GROUP_ORDER,
  type TodayGroup,
  type TodayGroups,
} from "../schema/todayPatientGroups";
import { canOpenVisit } from "../schema/todayPatientsModel";
import type { TodayPatient } from "../types/doctorExam";
import { PatientCell, ServiceCell } from "./TodayPatientCells";
import { TodayStatusBadge } from "./doctorStatus";

// Bảng "Bệnh nhân hôm nay" chia theo nhóm (R4-19). Cột STT hiện số thứ tự của lượt để khớp với dòng
// "Đang gọi: Số X".

function PatientRow({
  patient,
  group,
  isCalling,
  isResultReview,
}: {
  patient: TodayPatient;
  group: TodayGroup;
  isCalling: boolean;
  isResultReview: boolean;
}) {
  const open = canOpenVisit(patient);
  const activeForExam =
    isCalling ||
    patient.status === "IN_EXAMINATION" ||
    patient.status === "AWAITING_CONCLUSION";
  const highlightRow = isCalling || patient.status === "IN_EXAMINATION";
  const hasQueueNumber = patient.queueNumber != null;
  const scheduledAt = patient.scheduledAt;
  // UC32: bệnh nhân quay lại đọc kết quả mở thẳng mục cận lâm sàng.
  const section = isResultReview ? "paraclinical" : undefined;
  return (
    <TableRow
      role="row"
      className={cn(
        "motion-reduce:transition-none @max-[54rem]:grid @max-[54rem]:grid-cols-[4.5rem_minmax(0,1fr)] @max-[54rem]:items-start @max-[54rem]:gap-x-3 @max-[54rem]:gap-y-1 @max-[54rem]:rounded-xl @max-[54rem]:border @max-[54rem]:p-3",
        highlightRow
          ? "bg-primary/5! hover:bg-primary/10! @max-[54rem]:border-primary/25"
          : "@max-[54rem]:bg-card",
      )}
    >
      <TableCell
        role="cell"
        className="tabular-nums @max-[54rem]:row-span-5 @max-[54rem]:p-0"
      >
        <span className="@max-[54rem]:hidden">
          {patient.queueNumber ?? "—"}
        </span>
        <div className="flex flex-col items-center gap-1 rounded-lg bg-primary/5 px-1 py-2 text-center @min-[54rem]:hidden">
          {hasQueueNumber ? (
            <>
              <span className="text-xs text-muted-foreground">STT</span>
              <span className="text-lg leading-none font-semibold text-primary">
                {patient.queueNumber}
              </span>
            </>
          ) : scheduledAt ? (
            <time dateTime={scheduledAt} className="flex flex-col gap-1">
              <span className="text-lg leading-none font-semibold text-primary">
                {formatTime(scheduledAt)}
              </span>
              <span className="text-xs text-muted-foreground">
                {formatDate(scheduledAt)}
              </span>
            </time>
          ) : (
            <span className="text-xs text-muted-foreground">—</span>
          )}
        </div>
      </TableCell>
      <TableCell
        role="cell"
        className="min-w-0 wrap-anywhere whitespace-normal @max-[54rem]:col-start-2 @max-[54rem]:p-0 @max-[54rem]:text-base"
      >
        <PatientCell patient={patient} isCalling={isCalling} />
      </TableCell>
      <TableCell
        role="cell"
        className="min-w-0 text-xs wrap-anywhere whitespace-normal text-muted-foreground @max-[54rem]:col-start-2 @max-[54rem]:p-0"
      >
        <span className="@min-[54rem]:hidden">Mã bệnh nhân: </span>
        {patient.patientCode ?? "—"}
      </TableCell>
      <TableCell
        role="cell"
        className="min-w-0 wrap-anywhere whitespace-normal @max-[54rem]:col-start-2 @max-[54rem]:p-0"
      >
        <ServiceCell patient={patient} />
      </TableCell>
      <TableCell
        role="cell"
        className={cn(
          "whitespace-normal tabular-nums @max-[54rem]:col-start-2 @max-[54rem]:p-0 @max-[54rem]:text-xs @max-[54rem]:text-muted-foreground",
          (!hasQueueNumber || !scheduledAt) && "@max-[54rem]:hidden",
        )}
      >
        {scheduledAt ? (
          <time dateTime={scheduledAt}>{formatDateTime(scheduledAt)}</time>
        ) : (
          "—"
        )}
      </TableCell>
      <TableCell
        role="cell"
        className="whitespace-normal @max-[54rem]:col-start-2 @max-[54rem]:p-0"
      >
        <div className="flex flex-wrap gap-1">
          {group === "WAITING_QUEUE" ? (
            <StatusBadge tone={isResultReview ? "info" : "neutral"}>
              {isResultReview ? "Đọc kết quả" : "Khám mới"}
            </StatusBadge>
          ) : null}
          <TodayStatusBadge status={patient.status} />
        </div>
      </TableCell>
      <TableCell
        role="cell"
        className="whitespace-normal text-right @max-[54rem]:col-span-2 @max-[54rem]:row-start-6 @max-[54rem]:mt-2 @max-[54rem]:border-t @max-[54rem]:p-0 @max-[54rem]:pt-2"
      >
        {open ? (
          <Link
            href={doctorVisitHref(patient.visitId!, section)}
            className={buttonVariants({
              size: "sm",
              variant: "outline",
              className: cn(
                "text-primary @max-[54rem]:h-10",
                activeForExam && "border-primary/25 bg-primary/5",
              ),
            })}
          >
            <Stethoscope aria-hidden />
            {activeForExam ? "Mở lượt khám" : "Xem lượt khám"}
          </Link>
        ) : (
          <span className="text-xs text-muted-foreground">
            Chờ lễ tân tiếp nhận
          </span>
        )}
      </TableCell>
    </TableRow>
  );
}

function GroupRow({ group, count }: { group: TodayGroup; count: number }) {
  return (
    <TableRow
      role="row"
      className="bg-muted/40! hover:bg-muted/40! @max-[54rem]:block @max-[54rem]:rounded-lg @max-[54rem]:border-0 @max-[54rem]:bg-primary/5!"
    >
      <TableCell
        role="cell"
        colSpan={7}
        className="whitespace-normal py-2 font-semibold @max-[54rem]:block @max-[54rem]:px-3"
      >
        {TODAY_GROUP_LABELS[group]}
        <span className="ml-1.5 tabular-nums text-muted-foreground">
          ({count})
        </span>
        {group === "PARACLINICAL" ? (
          <span className="text-xs font-normal text-muted-foreground @max-[54rem]:block @min-[54rem]:ml-2">
            Chỉ xem, không gọi từ đây
          </span>
        ) : null}
      </TableCell>
    </TableRow>
  );
}

export function TodayPatientTable({
  groups,
  callingVisitId,
  reviewVisitIds,
}: {
  groups: TodayGroups;
  callingVisitId: string | null;
  reviewVisitIds: ReadonlySet<string>;
}) {
  return (
    <div className="@container min-w-0">
      <Table
        role="table"
        aria-label="Danh sách bệnh nhân hôm nay"
        className="table-fixed @max-[54rem]:block @min-[54rem]:overflow-hidden @min-[54rem]:rounded-xl @min-[54rem]:border @min-[54rem]:bg-card @min-[54rem]:shadow-xs"
      >
        <colgroup className="@max-[54rem]:hidden">
          <col className="w-[5%]" />
          <col className="w-[22%]" />
          <col className="w-[13%]" />
          <col />
          <col className="w-[12%]" />
          <col className="w-[12%]" />
          <col className="w-40" />
        </colgroup>
        <TableHeader role="rowgroup" className="@max-[54rem]:sr-only">
          <TableRow role="row">
            <TableHead scope="col">STT</TableHead>
            <TableHead scope="col">Tên bệnh nhân</TableHead>
            <TableHead scope="col">Mã bệnh nhân</TableHead>
            <TableHead scope="col">Dịch vụ / chỉ định</TableHead>
            <TableHead scope="col">Thời gian</TableHead>
            <TableHead scope="col">Trạng thái</TableHead>
            <TableHead scope="col" className="text-right">
              Tác vụ
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody
          role="rowgroup"
          className="[&_tr:nth-child(even)]:bg-transparent @max-[54rem]:grid @max-[54rem]:min-w-0 @max-[54rem]:gap-2 @max-[54rem]:[&_tr:last-child]:border-b"
        >
          {TODAY_GROUP_ORDER.map((group) =>
            groups[group].length ? (
              <Fragment key={group}>
                <GroupRow group={group} count={groups[group].length} />
                {groups[group].map((patient) => (
                  <PatientRow
                    key={
                      patient.visitId ??
                      patient.appointmentId ??
                      patient.patientName
                    }
                    patient={patient}
                    group={group}
                    isCalling={
                      callingVisitId !== null &&
                      patient.visitId === callingVisitId
                    }
                    isResultReview={
                      patient.visitId !== null &&
                      reviewVisitIds.has(patient.visitId)
                    }
                  />
                ))}
              </Fragment>
            ) : null,
          )}
        </TableBody>
      </Table>
    </div>
  );
}
