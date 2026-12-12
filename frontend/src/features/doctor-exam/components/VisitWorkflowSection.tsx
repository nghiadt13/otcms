"use client";

import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardPlus,
  FileText,
  Stethoscope,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Button } from "@/components/ui/button";

const sectionIcons = {
  examination: Stethoscope,
  paraclinical: ClipboardPlus,
  treatment: FileText,
  closing: CheckCircle2,
};

export function VisitWorkflowSection({
  id,
  title,
  description,
  actions,
  summary = [],
  unsaved,
  children,
}: {
  id: keyof typeof sectionIcons;
  title: string;
  description: string;
  actions?: ReactNode;
  summary?: string[];
  unsaved?: boolean;
  children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(true);
  const action = expanded ? "Thu gọn" : "Mở rộng";
  const Icon = expanded ? ChevronUp : ChevronDown;
  const SectionIcon = sectionIcons[id];
  const Heading = id === "examination" ? "h1" : "h2";

  return (
    <section
      id={id}
      aria-labelledby={`${id}-heading`}
      className="min-w-0 scroll-mt-28 rounded-xl border bg-card"
    >
      <div className="space-y-3 rounded-t-xl bg-primary/5 px-4 py-3 md:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Heading
            id={`${id}-heading`}
            className="flex min-w-0 items-center gap-2 text-lg font-semibold tracking-tight"
          >
            <SectionIcon aria-hidden className="size-5 shrink-0 text-primary" />
            {title}
          </Heading>
          <div className="flex flex-wrap items-center gap-2">
            {unsaved ? (
              <StatusBadge tone="warning" className="shrink-0">
                Chưa lưu
              </StatusBadge>
            ) : null}
            <Button
              type="button"
              variant="outline"
              className="h-9"
              aria-label={`${action} ${title}`}
              aria-expanded={expanded}
              aria-controls={`${id}-content`}
              onClick={() => setExpanded((current) => !current)}
            >
              <Icon aria-hidden />
              {action}
            </Button>
          </div>
        </div>
        {expanded ? (
          <>
            <p className="text-sm text-muted-foreground">{description}</p>
            {actions ? (
              <div className="flex flex-wrap items-center gap-2">{actions}</div>
            ) : null}
          </>
        ) : (
          <div className="grid min-w-0 gap-1 text-sm text-muted-foreground">
            {summary.length === 0
              ? "Chưa có dữ liệu"
              : summary.map((part, index) => (
                  <span
                    key={index}
                    className="line-clamp-2 min-w-0 wrap-anywhere"
                    title={part}
                  >
                    {part}
                  </span>
                ))}
          </div>
        )}
      </div>
      <div
        id={`${id}-content`}
        hidden={!expanded}
        className="min-w-0 border-t px-4 py-4 md:px-6"
      >
        {children}
      </div>
    </section>
  );
}
