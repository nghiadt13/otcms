"use client";

import { useSyncExternalStore } from "react";
import {
  CheckCircle2,
  ClipboardPlus,
  FileText,
  Stethoscope,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ClosingScreen } from "./ClosingScreen";
import { ExaminationScreen } from "./ExaminationScreen";
import { ParaclinicalResultsSummary } from "./ParaclinicalResultsSummary";
import { ParaclinicalScreen } from "./ParaclinicalScreen";
import { TreatmentScreen } from "./TreatmentScreen";
import { useVisitWorkspace } from "./VisitWorkspaceProvider";
import { VisitWorkflowScroll } from "./VisitWorkflowScroll";

const SECTIONS = [
  { id: "examination", label: "1. Khám lâm sàng", icon: Stethoscope },
  { id: "paraclinical", label: "2. Cận lâm sàng", icon: ClipboardPlus },
  { id: "treatment", label: "3. Điều trị & Đơn thuốc", icon: FileText },
  {
    id: "closing",
    label: "4. Điều kiện hoàn tất",
    icon: CheckCircle2,
  },
] as const;

function subscribeToHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

function getLocationHash() {
  return window.location.hash;
}

function getServerHash() {
  return "";
}

/**
 * Màn hình khám bệnh gộp 1 trang cho bác sĩ:
 * - Thanh neo dính trên cùng để nhảy nhanh giữa các phần.
 * - Cột trái (2/3): Khám lâm sàng → Cận lâm sàng → Điều trị & Đơn thuốc.
 * - Cột phải dính (1/3): Tóm tắt kết quả cận lâm sàng + Checklist điều kiện hoàn tất & nút kết thúc lượt.
 */
export function DoctorClinicalCockpit() {
  const { visitId, ordersRevision } = useVisitWorkspace();
  const hash = useSyncExternalStore(
    subscribeToHash,
    getLocationHash,
    getServerHash,
  );
  const activeId =
    SECTIONS.find(({ id }) => hash === `#${id}`)?.id ?? "examination";

  return (
    <div className="space-y-6">
      <VisitWorkflowScroll />

      <nav
        aria-label="Điều hướng nhanh phần khám"
        className="sticky top-0 z-20 -mx-4 flex flex-wrap items-center gap-1.5 border-b bg-background/95 px-4 py-2.5 backdrop-blur md:-mx-6 md:px-6"
      >
        {SECTIONS.map((section) => {
          const Icon = section.icon;
          const isActive = activeId === section.id;
          return (
            <a
              key={section.id}
              href={`#${section.id}`}
              aria-current={isActive ? "location" : undefined}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors motion-reduce:transition-none",
                isActive
                  ? "bg-secondary text-primary"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <Icon className="size-3.5" aria-hidden="true" />
              {section.label}
            </a>
          );
        })}
      </nav>

      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <div className="min-w-0 space-y-8 lg:col-span-8">
          <ExaminationScreen embedded />
          <ParaclinicalScreen embedded />
          <TreatmentScreen />
        </div>

        <aside
          aria-label="Tổng hợp kết quả và điều kiện hoàn tất"
          className="space-y-4 lg:sticky lg:top-16 lg:col-span-4"
        >
          <ParaclinicalResultsSummary
            visitId={visitId}
            ordersRevision={ordersRevision}
            anchorHref="#paraclinical"
          />
          <ClosingScreen />
        </aside>
      </div>
    </div>
  );
}
