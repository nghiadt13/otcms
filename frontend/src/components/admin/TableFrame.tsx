import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Khung bảng chuẩn khu admin: viền, nền thẻ, cuộn ngang ở màn hẹp. */
export function TableFrame({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border border-border bg-card shadow-xs",
        className,
      )}
    >
      {children}
    </div>
  );
}
