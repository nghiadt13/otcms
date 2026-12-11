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
import { formatDateTime } from "@/lib/format/formatDate";
import { doctorVisitHref } from "@/lib/routes/doctorRoutes";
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
  // UC32: bệnh nhân quay lại đọc kết quả mở thẳng mục cận lâm sàng.
  const section = isResultReview ? "paraclinical" : undefined;
  return (
    <TableRow
      className={highlightRow ? "bg-primary/5 hover:bg-primary/10" : undefined}
    >
      <TableCell className="w-[5%] whitespace-nowrap tabular-nums">
        <span>{patient.queueNumber ?? "—"}</span>
      </TableCell>
      <TableCell className="w-[12%] whitespace-normal font-mono break-all">
        {patient.patientCode ?? "—"}
      </TableCell>
      <TableCell className="w-[23%] whitespace-normal">
        <PatientCell patient={patient} isCalling={isCalling} />
      </TableCell>
      <TableCell className="w-[22%] whitespace-normal break-words">
        <ServiceCell patient={patient} />
      </TableCell>
      <TableCell className="w-[14%] whitespace-normal tabular-nums">
        {patient.scheduledAt ? formatDateTime(patient.scheduledAt) : "—"}
      </TableCell>
      <TableCell className="w-[10%] whitespace-normal">
        <div className="flex flex-wrap gap-1">
          {group === "WAITING_QUEUE" ? (
            <StatusBadge tone={isResultReview ? "info" : "neutral"}>
              {isResultReview ? "Đọc kết quả" : "Khám mới"}
            </StatusBadge>
          ) : null}
          <TodayStatusBadge status={patient.status} />
        </div>
      </TableCell>
      <TableCell className="w-[14%] whitespace-normal text-right">
        {open ? (
          <Link
            href={doctorVisitHref(patient.visitId!, section)}
            className={buttonVariants({
              size: "sm",
              variant: activeForExam ? "default" : "outline",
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
    <TableRow className="bg-muted/40 hover:bg-muted/40">
      <TableCell colSpan={7} className="whitespace-normal py-2 font-medium">
        {TODAY_GROUP_LABELS[group]}
        <span className="ml-1.5 tabular-nums text-muted-foreground">
          ({count})
        </span>
        {group === "PARACLINICAL" ? (
          <span className="ml-2 text-xs font-normal text-muted-foreground">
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
    <div className="rounded-lg border bg-card">
      <Table className="min-w-[48rem] table-fixed lg:min-w-0">
        <colgroup>
          <col className="w-[5%]" />
          <col className="w-[12%]" />
          <col className="w-[23%]" />
          <col className="w-[22%]" />
          <col className="w-[14%]" />
          <col className="w-[10%]" />
          <col className="w-[14%]" />
        </colgroup>
        <TableHeader>
          <TableRow>
            <TableHead>STT</TableHead>
            <TableHead>Mã bệnh nhân</TableHead>
            <TableHead>Tên bệnh nhân</TableHead>
            <TableHead>Dịch vụ / chỉ định</TableHead>
            <TableHead>Thời gian</TableHead>
            <TableHead>Trạng thái</TableHead>
            <TableHead className="text-right">Tác vụ</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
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
