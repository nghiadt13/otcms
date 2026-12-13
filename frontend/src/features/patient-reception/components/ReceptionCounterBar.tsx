"use client";

import Link from "next/link";
import { ArrowRight, Headphones, Layers } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export type IntakeLaneFilter = "QUEUE" | "CHECKED_IN" | "PAID_QR";

/**
 * Thanh điều phối quầy lễ tân theo mô hình 1 luồng gộp FIFO duy nhất:
 * - Luồng chờ quầy: xếp xen kẽ FIFO giữa Đặt lịch chưa thanh toán phí khám + Thu phí chỉ định tiền mặt.
 * - Bệnh nhân đã thanh toán phí khám đi thẳng quét QR; chỉ giữ tab phụ "Chờ quét QR · Đã TT" cho ca ngoại lệ.
 */
export function ReceptionCounterBar({
  assignedCounterLabel,
  unpaidCount,
  cashClinicalCount,
  walkInCount = 0,
  checkedInCount = 0,
  paidQrCount = 0,
  laneFilter,
  onLaneFilterChange,
  onCallNext,
  busy = false,
}: {
  assignedCounterLabel: string | null;
  unpaidCount: number;
  cashClinicalCount: number;
  walkInCount?: number;
  checkedInCount?: number;
  paidQrCount?: number;
  laneFilter: IntakeLaneFilter;
  onLaneFilterChange: (lane: IntakeLaneFilter) => void;
  onCallNext: () => void;
  busy?: boolean;
}) {
  const counterQueueCount = unpaidCount + cashClinicalCount + walkInCount;
  const canCallNext = !busy && counterQueueCount > 0;

  return (
    <section
      aria-label="Điều phối quầy lễ tân"
      className="mb-4 space-y-3 rounded-xl border bg-card p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Headphones className="size-4 text-primary" aria-hidden="true" />
          <span className="text-sm font-semibold">Điều phối quầy</span>
          {assignedCounterLabel && (
            <Badge variant="secondary">{assignedCounterLabel}</Badge>
          )}
          {/* <span className="text-xs text-muted-foreground">
            Luồng gộp FIFO: Dịch vụ khám ({unpaidCount}) + Dịch vụ chỉ định ({cashClinicalCount})
          </span> */}
        </div>

        <Button
          type="button"
          size="sm"
          disabled={!canCallNext}
          onClick={onCallNext}
        >
          Gọi lượt tiếp theo
          <ArrowRight className="ml-1.5 size-4" aria-hidden="true" />
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t pt-3 text-sm">
        <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Layers className="size-3.5" aria-hidden="true" />
          Luồng chờ:
        </span>
        <Button
          type="button"
          size="sm"
          variant={laneFilter === "QUEUE" ? "secondary" : "outline"}
          onClick={() => onLaneFilterChange("QUEUE")}
        >
          Luồng chờ quầy
          <Badge variant="secondary" className="ml-1.5">
            {counterQueueCount}
          </Badge>
        </Button>
        <Button
          type="button"
          size="sm"
          variant={laneFilter === "CHECKED_IN" ? "secondary" : "outline"}
          onClick={() => onLaneFilterChange("CHECKED_IN")}
        >
          Đã tiếp nhận
          <Badge variant="secondary" className="ml-1.5">
            {checkedInCount}
          </Badge>
        </Button>
        <Button
          type="button"
          size="sm"
          variant={laneFilter === "PAID_QR" ? "secondary" : "outline"}
          onClick={() => onLaneFilterChange("PAID_QR")}
        >
          Chờ quét QR · Đã TT
          <Badge variant="secondary" className="ml-1.5">
            {paidQrCount}
          </Badge>
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          nativeButton={false}
          render={<Link href="/reception/orders" />}
        >
          Tra cứu tất cả chỉ định
        </Button>
      </div>
    </section>
  );
}
