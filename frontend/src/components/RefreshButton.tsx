"use client";

import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Nút làm mới dữ liệu thống nhất đặt ở PageHeader các màn hình vận hành. */
export function RefreshButton({
  loading = false,
  onClick,
  label = "Làm mới",
}: {
  loading?: boolean;
  onClick: () => void;
  label?: string;
}) {
  return (
    <Button variant="outline" disabled={loading} onClick={onClick}>
      <RefreshCw
        aria-hidden
        className={cn(loading && "animate-spin motion-reduce:animate-none")}
      />
      {loading ? "Đang tải..." : label}
    </Button>
  );
}
