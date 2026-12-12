"use client";

import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Stethoscope,
  UsersRound,
} from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { buttonVariants } from "@/components/ui/button";
import { formatDate, formatTime, todayIsoDate } from "@/lib/format/formatDate";
import { DOCTOR_ROUTES, doctorVisitHref } from "@/lib/routes/doctorRoutes";
import { useTodayPatients } from "../hooks/useDoctorData";
import {
  canOpenVisit,
  countByStatus,
  sortTodayPatients,
} from "../schema/todayPatientsModel";
import { DoctorLoadState } from "./DoctorLoadState";
import { TodayStatusBadge } from "./doctorStatus";

// Bảng điều khiển: tóm tắt công việc trong ngày và lối vào bệnh nhân cần xử lý (R3 màn 4).
// Chỉ gồm những gì BE trả được; "ảnh mới cần xem" chờ BE liệt kê ca chụp theo bác sĩ.

const STATS = [
  ["WAITING_FOR_EXAMINATION", "Chờ khám", Clock3],
  ["IN_EXAMINATION", "Đang khám", Stethoscope],
  ["AWAITING_CONCLUSION", "Chờ kết luận", ClipboardList],
  ["COMPLETED", "Đã hoàn tất", CheckCircle2],
] as const;

export function DoctorDashboard() {
  const { data, error, loading, refresh } = useTodayPatients();
  const counts = countByStatus(data ?? []);
  const active = sortTodayPatients(
    (data ?? []).filter(
      (p) =>
        canOpenVisit(p) &&
        (p.status === "IN_EXAMINATION" ||
          p.status === "AWAITING_CONCLUSION" ||
          p.status === "WAITING_FOR_EXAMINATION"),
    ),
  );

  return (
    <div className="@container min-w-0">
      <PageHeader
        title="Bảng điều khiển"
        description={`${formatDate(todayIsoDate())} · Công việc của bạn trong ngày.`}
        actions={
          <Link
            href={DOCTOR_ROUTES.todayPatients}
            className={buttonVariants({
              variant: "outline",
              className: "h-10 text-primary",
            })}
          >
            Bệnh nhân hôm nay
            <ArrowRight aria-hidden />
          </Link>
        }
      />
      {loading || error || !data ? (
        <DoctorLoadState loading={loading} error={error} retry={refresh} />
      ) : (
        <div className="space-y-6">
          <dl
            aria-label="Số lượt khám trong ngày"
            className="grid grid-cols-2 gap-3 @2xl:grid-cols-4"
          >
            {STATS.map(([status, label, Icon]) => (
              <div
                key={status}
                className="min-w-0 rounded-xl border bg-card p-3 @2xl:p-4"
              >
                <dt className="flex items-center gap-2 text-sm font-medium">
                  <Icon aria-hidden className="size-4 shrink-0 text-primary" />
                  {label}
                </dt>
                <dd className="mt-2 text-3xl leading-none font-semibold text-primary tabular-nums">
                  {counts[status]}
                </dd>
              </div>
            ))}
          </dl>

          <section aria-labelledby="todo-title">
            <h2 id="todo-title" className="mb-3 text-lg font-semibold">
              Cần xử lý
            </h2>
            {active.length === 0 ? (
              <div className="flex items-center gap-3 rounded-xl border bg-card p-4">
                <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/5 text-primary">
                  <UsersRound aria-hidden className="size-5" />
                </div>
                <p className="text-sm text-muted-foreground">
                  Không có bệnh nhân nào đang chờ bạn.
                </p>
              </div>
            ) : (
              <ul className="space-y-3">
                {active.map((patient) => (
                  <li
                    key={patient.visitId}
                    className="grid gap-3 rounded-xl border bg-card p-3 @2xl:grid-cols-[minmax(0,1fr)_auto] @2xl:items-center @2xl:px-4"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="flex w-16 shrink-0 flex-col items-center gap-1 rounded-lg bg-primary/5 px-1 py-2 text-primary">
                        <Clock3 aria-hidden className="size-4" />
                        {patient.scheduledAt ? (
                          <time
                            dateTime={patient.scheduledAt}
                            className="font-semibold tabular-nums"
                          >
                            {formatTime(patient.scheduledAt)}
                          </time>
                        ) : (
                          <span className="font-semibold">—</span>
                        )}
                      </div>
                      <div className="min-w-0 space-y-1 wrap-anywhere">
                        <p className="font-semibold">{patient.patientName}</p>
                        <p className="text-sm text-muted-foreground">
                          {patient.serviceName}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 @2xl:justify-end @2xl:gap-3 @2xl:border-0 @2xl:pt-0">
                      <TodayStatusBadge status={patient.status} />
                      <Link
                        href={doctorVisitHref(patient.visitId!)}
                        className={buttonVariants({
                          variant: "outline",
                          className: "h-10 text-primary",
                        })}
                      >
                        Mở lượt khám
                        <ArrowRight aria-hidden />
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
