"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Headphones, Layers } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";

export type CounterMode = "INTAKE" | "BILLING" | "HYBRID";
export type IntakeLaneFilter = "ALL" | "PAID" | "UNPAID" | "CHECKED_IN";

const STORAGE_MODE_KEY = "otcms:reception-counter-mode";

function readStoredMode(): CounterMode {
  if (typeof window === "undefined") return "INTAKE";
  try {
    const raw = window.localStorage.getItem(STORAGE_MODE_KEY) as CounterMode | null;
    return raw === "INTAKE" || raw === "BILLING" || raw === "HYBRID" ? raw : "INTAKE";
  } catch {
    return "INTAKE";
  }
}

export function ReceptionCounterBar({
  assignedCounterLabel,
  paidCount,
  unpaidCount,
  checkedInCount = 0,
  clinicalBillingCount,
  laneFilter,
  onLaneFilterChange,
  onCallNextIntake,
  busy = false,
}: {
  assignedCounterLabel: string | null;
  paidCount: number;
  unpaidCount: number;
  checkedInCount?: number;
  clinicalBillingCount: number;
  laneFilter: IntakeLaneFilter;
  onLaneFilterChange: (lane: IntakeLaneFilter) => void;
  onCallNextIntake: () => void;
  busy?: boolean;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<CounterMode>(readStoredMode);

  function selectMode(next: CounterMode) {
    setMode(next);
    try {
      window.localStorage.setItem(STORAGE_MODE_KEY, next);
    } catch {
      /* ignore storage errors */
    }
  }

  const hasIntake = paidCount + unpaidCount > 0;
  const canCallNext =
    !busy &&
    (mode === "INTAKE"
      ? hasIntake
      : mode === "BILLING"
        ? clinicalBillingCount > 0
        : hasIntake || clinicalBillingCount > 0);

  function handleCallNext() {
    if (mode === "BILLING") {
      router.push("/reception/orders");
      return;
    }
    if (mode === "HYBRID" && clinicalBillingCount > 0) {
      router.push("/reception/orders");
      return;
    }
    onCallNextIntake();
  }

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
          <NativeSelect
            aria-label="Chế độ quầy"
            value={mode}
            onChange={(event) => selectMode(event.target.value as CounterMode)}
          >
            <option value="INTAKE">Chế độ: Tiếp nhận (A → B)</option>
            <option value="BILLING">Chế độ: Thu phí chỉ định (C)</option>
            <option value="HYBRID">Chế độ: Linh hoạt (C → A → B)</option>
          </NativeSelect>
        </div>

        <Button
          type="button"
          size="sm"
          disabled={!canCallNext}
          onClick={handleCallNext}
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
          variant={laneFilter === "ALL" ? "secondary" : "outline"}
          onClick={() => onLaneFilterChange("ALL")}
        >
          Tất cả ({paidCount + unpaidCount})
        </Button>
        <Button
          type="button"
          size="sm"
          variant={laneFilter === "PAID" ? "secondary" : "outline"}
          onClick={() => onLaneFilterChange("PAID")}
        >
          Hàng A · Đã thanh toán
          <Badge variant="secondary" className="ml-1.5">
            {paidCount}
          </Badge>
        </Button>
        <Button
          type="button"
          size="sm"
          variant={laneFilter === "UNPAID" ? "secondary" : "outline"}
          onClick={() => onLaneFilterChange("UNPAID")}
        >
          Hàng B · Chưa thanh toán
          <Badge variant="secondary" className="ml-1.5">
            {unpaidCount}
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
          variant="outline"
          nativeButton={false}
          render={<Link href="/reception/orders" />}
        >
          Hàng C · Thu phí chỉ định
          <Badge variant="secondary" className="ml-1.5">
            {clinicalBillingCount}
          </Badge>
        </Button>
      </div>
    </section>
  );
}
