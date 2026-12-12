"use client";

import { RefreshCw, Search } from "lucide-react";
import { useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDate, todayIsoDate } from "@/lib/format/formatDate";
import { cn } from "@/lib/utils";
import { useTodayPatients } from "../hooks/useDoctorData";
import { useDoctorRoomQueue } from "../hooks/useDoctorRoomQueue";
import {
  groupTodayPatients,
  reviewVisitIdSet,
} from "../schema/todayPatientGroups";
import {
  TODAY_FILTERS,
  countByStatus,
  filterPatients,
  type TodayFilter,
} from "../schema/todayPatientsModel";
import type { RoomQueueEntry } from "../types/doctorExam";
import { TODAY_STATUS_LABELS } from "./doctorStatus";
import { DoctorLoadState } from "./DoctorLoadState";
import { TodayCallPanel } from "./TodayCallPanel";
import { TodayPatientTable } from "./TodayPatientTable";

const FILTER_LABELS: Record<TodayFilter, string> = {
  ...TODAY_STATUS_LABELS,
  ALL: "Tất cả",
};

export function TodayPatientsScreen() {
  const { data, error, loading, refresh } = useTodayPatients();
  const room = useDoctorRoomQueue();
  const [filter, setFilter] = useState<TodayFilter>("ALL");
  const [query, setQuery] = useState("");
  const activePatients = (data ?? []).filter(
    (patient) => patient.status !== "COMPLETED",
  );
  const counts = countByStatus(activePatients);
  const rows = filterPatients(activePatients, filter, query);
  const unifiedEntries = room.board?.entries ?? [];
  const groups = groupTodayPatients(rows, unifiedEntries);
  const reviewVisitIds = reviewVisitIdSet(unifiedEntries);

  function refreshAll() {
    refresh();
    room.refresh();
  }

  // Sau khi gọi được: hiện ngay người vừa gọi, rồi tải lại hai danh sách.
  function onCalled(entry: RoomQueueEntry) {
    room.markCalled(entry);
    refreshAll();
  }

  function onMarkedAbsent() {
    room.clearCalling();
    refreshAll();
  }

  return (
    <>
      <PageHeader
        title="Bệnh nhân hôm nay"
        description={`${formatDate(todayIsoDate())} · Bệnh nhân đặt hẹn và vãng lai được giao cho bạn, cùng các lượt khám đang chờ kết luận.`}
        actions={
          <Button variant="outline" onClick={refreshAll} disabled={loading}>
            <RefreshCw
              aria-hidden
              className={cn(
                loading && "animate-spin motion-reduce:animate-none",
              )}
            />
            {loading ? "Đang tải..." : "Làm mới"}
          </Button>
        }
      />

      <TodayCallPanel
        board={room.board}
        patients={activePatients}
        error={room.error}
        onCalled={onCalled}
        onMarkedAbsent={onMarkedAbsent}
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div
          role="group"
          aria-label="Lọc theo trạng thái"
          className="flex flex-wrap gap-1.5"
        >
          {TODAY_FILTERS.filter((item) => item !== "COMPLETED").map((item) => (
            <Button
              key={item}
              size="sm"
              variant={filter === item ? "default" : "outline"}
              aria-pressed={filter === item}
              onClick={() => setFilter(item)}
            >
              {FILTER_LABELS[item]}
              <span
                className={cn(
                  "tabular-nums",
                  filter === item ? "opacity-90" : "text-muted-foreground",
                )}
              >
                {counts[item]}
              </span>
            </Button>
          ))}
        </div>
        <div className="relative ml-auto w-full sm:w-72 lg:w-80">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            maxLength={100}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Tìm theo tên hoặc mã bệnh nhân"
            aria-label="Tìm bệnh nhân"
            className="pl-8"
          />
        </div>
      </div>

      {loading || error ? (
        <DoctorLoadState loading={loading} error={error} retry={refresh} />
      ) : rows.length === 0 ? (
        <div className="rounded-lg border bg-card px-4 py-12 text-center">
          <p className="font-medium">
            {activePatients.length
              ? "Không có bệnh nhân phù hợp"
              : "Hôm nay chưa có bệnh nhân"}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {activePatients.length
              ? "Thử đổi bộ lọc hoặc từ khóa tìm kiếm."
              : "Bệnh nhân được lễ tân tiếp nhận sẽ hiện ở đây."}
          </p>
        </div>
      ) : (
        <div>
          <p aria-live="polite" className="mb-2 text-sm text-muted-foreground">
            Hiển thị {rows.length} / {activePatients.length} bệnh nhân
          </p>
          <TodayPatientTable
            groups={groups}
            callingVisitId={room.board?.calling?.visitId ?? null}
            reviewVisitIds={reviewVisitIds}
          />
        </div>
      )}
    </>
  );
}
