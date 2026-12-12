"use client";

import { ChevronDown, ChevronUp } from "lucide-react";
import { useState, type ReactNode } from "react";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Button } from "@/components/ui/button";

export function VisitWorkflowSection({
  id,
  title,
  description,
  actions,
  summary = [],
  unsaved,
  children,
}: {
  id: string;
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
  const Heading = id === "examination" ? "h1" : "h2";

  return (
    <section
      id={id}
      aria-labelledby={`${id}-heading`}
      className="scroll-mt-24 border-t pt-6 first-of-type:border-t-0 first-of-type:pt-0"
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <Heading
          id={`${id}-heading`}
          className="text-2xl font-semibold tracking-tight"
        >
          {title}
        </Heading>
        <div className="flex flex-wrap items-center gap-2">
          {expanded ? actions : null}
          <Button
            type="button"
            variant="outline"
            size="sm"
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
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      ) : (
        <div className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
          <div className="flex min-w-0 gap-2">
            {summary.length === 0
              ? "Chưa có dữ liệu"
              : summary.map((part, index) => (
                  <span key={index} className="min-w-0 truncate" title={part}>
                    {part}
                  </span>
                ))}
          </div>
          {unsaved ? (
            <StatusBadge tone="warning" className="shrink-0">
              Chưa lưu
            </StatusBadge>
          ) : null}
        </div>
      )}
      <div id={`${id}-content`} hidden={!expanded}>
        <div className="mt-6">{children}</div>
      </div>
    </section>
  );
}
