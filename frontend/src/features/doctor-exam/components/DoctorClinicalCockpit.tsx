"use client";

import { useSyncExternalStore } from "react";
import {
  CheckCircle2,
  ClipboardPlus,
  FileText,
  Stethoscope,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useDoctorDemoMode } from "../hooks/useDoctorData";
import { ClosingScreen } from "./ClosingScreen";
import { ExaminationScreen } from "./ExaminationScreen";
import { ParaclinicalResultsSummary } from "./ParaclinicalResultsSummary";
import { ParaclinicalScreen } from "./ParaclinicalScreen";
import { ResultSheetPanel } from "./ResultSheetPanel";
import { TreatmentScreen } from "./TreatmentScreen";
import { useVisitWorkspace } from "./VisitWorkspaceProvider";
import { VisitWorkflowScroll } from "./VisitWorkflowScroll";

const SECTIONS = [
  { id: "examination", label: "Khám bệnh", icon: Stethoscope },
  { id: "paraclinical", label: "Cận lâm sàng", icon: ClipboardPlus },
  { id: "treatment", label: "Điều trị và đơn thuốc", icon: FileText },
  {
    id: "closing",
    label: "Hoàn tất lượt khám",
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
  const { visitId, context, ordersRevision } = useVisitWorkspace();
  const demo = useDoctorDemoMode();
  const hash = useSyncExternalStore(
    subscribeToHash,
    getLocationHash,
    getServerHash,
  );
  const activeId =
    SECTIONS.find(({ id }) => hash === `#${id}`)?.id ?? "examination";

  if (!demo && context?.status === "COMPLETED")
    return <ResultSheetPanel visitId={visitId} />;

  return (
    <div className="@container min-w-0 space-y-4">
      <VisitWorkflowScroll />

      <nav
        aria-label="Điều hướng nhanh phần khám"
        className="sticky top-0 z-20 grid grid-cols-2 gap-1.5 rounded-xl border bg-card p-2 @2xl:flex @2xl:flex-wrap"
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
                "inline-flex min-h-10 min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none @2xl:px-3",
                isActive
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              {section.label}
            </a>
          );
        })}
      </nav>

      <div className="grid gap-4 @4xl:grid-cols-[minmax(0,2fr)_minmax(18rem,1fr)] @4xl:items-start">
        <div className="min-w-0 space-y-4">
          <ExaminationScreen embedded />
          <ParaclinicalScreen embedded />
          <TreatmentScreen />
        </div>

        <aside
          aria-label="Tổng hợp kết quả và điều kiện hoàn tất"
          className="min-w-0 space-y-4 @4xl:sticky @4xl:top-20"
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
