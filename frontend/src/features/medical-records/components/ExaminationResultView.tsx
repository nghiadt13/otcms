"use client";

import { ArrowLeft, CircleAlert } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { CARE_RELATIONSHIP_LABELS } from "@/lib/domain/careRelationship";
import {
  VISIT_STATUS_LABELS,
  VISIT_STATUS_TONE,
} from "@/lib/domain/clinicVisit";
import { formatDate } from "@/lib/format/formatDate";
import { PATIENT_ROUTES } from "@/lib/routes/patientRoutes";
import type { ExaminationResult } from "../types/examinationResult";
import {
  ExaminationResultBlocks,
  buildResultSections,
} from "./ExaminationResultBlocks";
import { VisitNavigation } from "./VisitNavigation";

/**
 * Chi tiết một lượt khám. Đầu trang nói rõ "của ai" và trạng thái; lượt Chưa hoàn tất
 * có thông báo; các khối thu gọn/mở rộng theo `visibleBlocks`.
 */
export function ExaminationResultView({
  actions,
  result,
}: {
  actions?: ReactNode;
  result: ExaminationResult;
}) {
  const sections = buildResultSections(result);
  const incomplete = result.status === "INCOMPLETE";
  const [openIds, setOpenIds] = useState<Set<string>>(() => new Set());

  function toggleSection(id: string) {
    setOpenIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <Link
          href={PATIENT_ROUTES.visitHistory}
          className="inline-flex min-h-11 items-center gap-2 rounded-md text-base font-semibold text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft aria-hidden className="size-5" />
          Lịch sử khám bệnh
        </Link>
        <VisitNavigation
          previousVisitId={result.previousVisitId}
          nextVisitId={result.nextVisitId}
        />
      </div>

      <header className="space-y-4 rounded-[12px] border bg-card p-4 text-card-foreground sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <h1 className="min-w-0 text-2xl font-semibold tracking-tight">
            Chi tiết kết quả khám
          </h1>
          {actions ? (
            <div className="flex flex-wrap gap-3">{actions}</div>
          ) : null}
        </div>
        {/* Ba dòng nhãn – giá trị xếp dọc: người khám, ngày khám, trạng thái. */}
        <dl className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-x-4 gap-y-3 border-t pt-4 text-base">
          <dt className="text-sm text-muted-foreground">Người khám</dt>
          <dd className="wrap-break-word">
            <span className="font-semibold">{result.patient.fullName}</span>
            <span className="text-muted-foreground">
              {" ("}
              {CARE_RELATIONSHIP_LABELS[result.patient.relationship]}
              {")"}
            </span>
          </dd>
          <dt className="text-sm text-muted-foreground">Ngày khám</dt>
          <dd className="font-medium tabular-nums">
            <time dateTime={result.visitDate}>
              {formatDate(result.visitDate)}
            </time>
          </dd>
          <dt className="text-sm text-muted-foreground">Trạng thái</dt>
          <dd>
            <StatusBadge
              tone={VISIT_STATUS_TONE[result.status]}
              className="h-auto px-2.5 py-1 text-sm"
            >
              {VISIT_STATUS_LABELS[result.status]}
            </StatusBadge>
          </dd>
        </dl>
      </header>

      {incomplete ? (
        <Alert
          role="status"
          className="rounded-[12px] border-warning/30 bg-warning-soft px-4 py-3 text-warning"
        >
          <CircleAlert aria-hidden />
          <AlertTitle className="text-base">
            Lượt khám chưa được bác sĩ kết luận.
          </AlertTitle>
          <AlertDescription className="text-base">
            Các mục kết luận và đơn thuốc sẽ hiển thị khi hồ sơ được hoàn tất.
            Thông tin hành chính, hình ảnh và PDF đã phát hành vẫn có thể xem.
          </AlertDescription>
        </Alert>
      ) : null}

      {sections.length === 0 ? (
        <p className="text-base text-muted-foreground">
          Lượt khám này chưa có nội dung để hiển thị.
        </p>
      ) : null}

      <ExaminationResultBlocks
        sections={sections}
        openIds={openIds}
        onToggle={toggleSection}
      />
    </div>
  );
}
