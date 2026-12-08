"use client";

import {
  ArrowLeft,
  CalendarDays,
  ChevronsDownUp,
  ChevronsUpDown,
  CircleAlert,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { PortalPageHeader } from "@/components/patient/PortalPageHeader";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { CARE_RELATIONSHIP_LABELS } from "@/lib/domain/careRelationship";
import {
  VISIT_STATUS_LABELS,
  VISIT_STATUS_TONE,
} from "@/lib/domain/clinicVisit";
import { formatDate } from "@/lib/format/formatDate";
import { PATIENT_ROUTES } from "@/lib/routes/patientRoutes";
import { cn } from "@/lib/utils";
import type { ExaminationResult } from "../types/examinationResult";
import {
  ExaminationResultBlocks,
  buildResultSections,
} from "./ExaminationResultBlocks";
import { VisitNavigation } from "./VisitNavigation";

/**
 * Chi tiết một lượt khám. Đầu trang nói rõ "của ai" và trạng thái; lượt Chưa hoàn tất
 * có thông báo; mục lục chỉ neo tới các khối thật sự hiện; các khối theo `visibleBlocks`.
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
  const allOpen =
    sections.length > 0 && sections.every((section) => openIds.has(section.id));
  const hasOddSections = sections.length % 2 === 1;

  function toggleSection(id: string) {
    setOpenIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function openAndScrollTo(id: string) {
    setOpenIds((current) => {
      if (current.has(id)) return current;
      const next = new Set(current);
      next.add(id);
      return next;
    });
    window.requestAnimationFrame(() => {
      document
        .getElementById(id)
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function toggleAll() {
    setOpenIds(
      allOpen ? new Set() : new Set(sections.map((section) => section.id)),
    );
  }
  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <Link
          href={PATIENT_ROUTES.results}
          className="inline-flex min-h-11 items-center gap-2 rounded-md text-base font-semibold text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft aria-hidden className="size-5" />
          Kết quả khám
        </Link>
        <VisitNavigation
          previousVisitId={result.previousVisitId}
          nextVisitId={result.nextVisitId}
        />
      </div>

      <header className="rounded-[12px] border bg-card px-4 pt-4 text-card-foreground sm:px-5">
        <PortalPageHeader
          actions={actions}
          title="Chi tiết kết quả khám"
          description={
            <span className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <span className="inline-flex min-w-0 items-start gap-2">
                <UserRound
                  aria-hidden
                  className="mt-0.5 size-5 shrink-0 text-primary"
                />
                <span className="wrap-break-word">
                  <span className="font-semibold text-foreground">
                    {result.patient.fullName}
                  </span>
                  {" ("}
                  {CARE_RELATIONSHIP_LABELS[result.patient.relationship]}
                  {")"}
                </span>
              </span>
              <span className="inline-flex items-center gap-2">
                <CalendarDays
                  aria-hidden
                  className="size-5 shrink-0 text-primary"
                />
                <time dateTime={result.visitDate} className="tabular-nums">
                  {formatDate(result.visitDate)}
                </time>
              </span>
              <StatusBadge
                tone={VISIT_STATUS_TONE[result.status]}
                className="h-auto px-2.5 py-1 text-sm"
              >
                {VISIT_STATUS_LABELS[result.status]}
              </StatusBadge>
            </span>
          }
        />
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

      {sections.length > 0 ? (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium text-muted-foreground">
              Chọn mục cần xem
            </p>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-9 cursor-pointer gap-1.5 px-2.5 text-sm font-medium text-primary hover:bg-secondary hover:text-primary"
              onClick={toggleAll}
            >
              {allOpen ? (
                <>
                  <ChevronsDownUp aria-hidden className="size-4" />
                  Thu gọn tất cả
                </>
              ) : (
                <>
                  <ChevronsUpDown aria-hidden className="size-4" />
                  Mở tất cả
                </>
              )}
            </Button>
          </div>
          <nav
            aria-label="Mục lục kết quả"
            className="grid grid-cols-2 gap-2.5 sm:grid-cols-3"
          >
            {sections.map((section, index) => {
              const isOpen = openIds.has(section.id);
              const spanFullOnMobile =
                hasOddSections && index === sections.length - 1;
              return (
                <a
                  key={section.id}
                  href={`#${section.id}`}
                  aria-current={isOpen ? "true" : undefined}
                  onClick={(event) => {
                    event.preventDefault();
                    openAndScrollTo(section.id);
                  }}
                  className={cn(
                    "flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-center text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none sm:text-base",
                    isOpen
                      ? "border-primary bg-primary/10 text-primary shadow-xs"
                      : "border-primary/15 bg-card text-foreground hover:border-primary/40 hover:bg-secondary/60",
                    spanFullOnMobile && "col-span-2 sm:col-span-1",
                  )}
                >
                  <section.icon
                    aria-hidden
                    className={cn(
                      "size-4 shrink-0",
                      isOpen ? "text-primary" : "text-primary/80",
                    )}
                  />
                  <span className="truncate">{section.shortTitle}</span>
                </a>
              );
            })}
          </nav>
        </div>
      ) : (
        <p className="text-base text-muted-foreground">
          Lượt khám này chưa có nội dung để hiển thị.
        </p>
      )}

      <ExaminationResultBlocks
        sections={sections}
        openIds={openIds}
        onToggle={toggleSection}
      />
    </div>
  );
}
