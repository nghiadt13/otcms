"use client";

import { ChevronRight, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Một khối của kết quả khám dạng thu gọn/mở rộng (accordion): ban đầu chỉ hiện tiêu đề h2,
 * bấm vào tiêu đề hoặc badge mục lục sẽ mở nội dung chi tiết.
 */
export function ResultSection({
  id,
  title,
  icon: Icon,
  open,
  onToggle,
  children,
}: {
  id: string;
  title: string;
  icon: LucideIcon;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const panelId = `${id}-panel`;
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={cn(
        "min-w-0 scroll-mt-52 overflow-hidden rounded-[12px] border bg-card text-card-foreground transition-colors duration-200 md:scroll-mt-28",
        open ? "border-primary/35 shadow-xs" : "border-border",
      )}
    >
      <h2 id={`${id}-title`} className="m-0">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={onToggle}
          className={cn(
            "flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition-colors duration-150 hover:bg-secondary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-5",
            open && "bg-secondary/30",
          )}
        >
          <span className="flex min-w-0 items-center gap-3">
            <span
              className={cn(
                "grid size-9 shrink-0 place-items-center rounded-lg transition-colors duration-150",
                open
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-primary",
              )}
            >
              <Icon aria-hidden className="size-5" />
            </span>
            <span className="truncate text-base font-semibold sm:text-lg">
              {title}
            </span>
          </span>
          {/* Đóng: mũi tên ">"; mở: xoay xuống "v". */}
          <ChevronRight
            aria-hidden
            className={cn(
              "size-5 shrink-0 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none",
              open && "rotate-90 text-primary",
            )}
          />
        </button>
      </h2>
      {open ? (
        <div
          id={panelId}
          role="region"
          aria-labelledby={`${id}-title`}
          className="border-t px-4 py-3.5 sm:px-5 sm:py-4"
        >
          {children}
        </div>
      ) : null}
    </section>
  );
}
