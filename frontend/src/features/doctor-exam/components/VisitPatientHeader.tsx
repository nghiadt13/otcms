"use client";

import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Clock,
  History,
  PlayCircle,
  ShieldAlert,
  Stethoscope,
} from "lucide-react";
import { useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatTime } from "@/lib/format/formatDate";
import { notifySuccess } from "@/lib/messages/notify";
import { cn } from "@/lib/utils";
import { getDoctorExamApi } from "../api/doctorExamApi";
import { notifyDoctorError } from "../schema/doctorErrors";
import { TodayStatusBadge } from "./doctorStatus";
import { useVisitWorkspace } from "./VisitWorkspaceProvider";

// Thanh thông tin tối thiểu của bệnh nhân luôn hiện trong workspace khám (R3 màn 9, BR-13):
// họ tên, tuổi, giới, mã bệnh nhân, dị ứng, tiền sử; không có số điện thoại hay địa chỉ.

const LONG_HISTORY_THRESHOLD = 140;

function initials(name: string | null): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  return (
    words.length
      ? words
          .slice(-2)
          .map((w) => w[0])
          .join("")
      : "?"
  ).toUpperCase();
}

export function VisitPatientHeader() {
  const { context, isCalledInRoom, loading, error, refresh } =
    useVisitWorkspace();
  const [starting, setStarting] = useState(false);
  const [historyExpanded, setHistoryExpanded] = useState(false);

  if (loading && !context)
    return (
      <Skeleton
        aria-label="Đang tải thông tin bệnh nhân"
        className="mb-5 h-32 w-full rounded-xl"
      />
    );
  if (error || !context)
    return (
      <Alert variant="destructive" className="mb-5">
        <AlertDescription className="flex items-center justify-between gap-3">
          Không tải được thông tin bệnh nhân của lượt khám này.
          <Button size="sm" variant="outline" onClick={refresh}>
            Thử lại
          </Button>
        </AlertDescription>
      </Alert>
    );

  const canStart =
    context.status === "WAITING_FOR_EXAMINATION" && isCalledInRoom;

  async function start() {
    if (!context) return;
    setStarting(true);
    try {
      await getDoctorExamApi().startExamination(context);
      notifySuccess("MSG-43");
      refresh();
    } catch (cause) {
      notifyDoctorError(cause);
    } finally {
      setStarting(false);
    }
  }

  const demographics = [
    context.age !== null ? `${context.age} tuổi` : null,
    context.sex,
  ].filter(Boolean);
  const hasAllergyAlert =
    Boolean(context.allergies) && context.allergies !== "Không";
  const medicalHistory = context.medicalHistory?.trim() || "";
  const isLongHistory = medicalHistory.length > LONG_HISTORY_THRESHOLD;

  return (
    <Card className="mb-5" aria-label="Thông tin bệnh nhân của lượt khám">
      <CardContent className="space-y-4 py-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 flex-1 items-center gap-3.5">
            <span
              aria-hidden
              className="flex size-11 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-semibold text-primary"
            >
              {initials(context.patientName)}
            </span>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-lg font-semibold tracking-tight">
                  {context.patientName ?? "Chưa tải được tên bệnh nhân"}
                </h2>
                {context.patientCode ? (
                  <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground">
                    {context.patientCode}
                  </span>
                ) : null}
                {demographics.length > 0 ? (
                  <span className="text-sm text-muted-foreground">
                    · {demographics.join(" · ")}
                  </span>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                {context.serviceName ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Stethoscope
                      className="size-3.5 text-primary"
                      aria-hidden
                    />
                    {context.serviceName}
                  </span>
                ) : null}
                {context.scheduledAt ? (
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    <Clock className="size-3.5" aria-hidden />
                    {formatTime(context.scheduledAt)}
                  </span>
                ) : null}
                {demographics.length === 0 && !context.patientCode ? (
                  <span>
                    Tuổi, giới tính và mã bệnh nhân chưa có từ hệ thống
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            {context.status ? (
              <TodayStatusBadge status={context.status} />
            ) : null}
            {canStart ? (
              <Button size="sm" onClick={start} disabled={starting || loading}>
                <PlayCircle aria-hidden />
                {starting ? "Đang bắt đầu..." : "Bắt đầu khám"}
              </Button>
            ) : null}
          </div>
        </div>

        {context.status !== "COMPLETED" && (
          <div className="grid gap-3 border-t pt-3.5 md:grid-cols-12">
            {/* Dị ứng: luôn hiển thị đầy đủ 100% để bác sĩ không bỏ sót */}
            <div
              className={cn(
                "rounded-lg border px-3.5 py-2.5 md:col-span-5",
                !context.allergiesLoaded && context.patientProfileId
                  ? "border-warning/40 bg-warning-soft/70"
                  : hasAllergyAlert
                    ? "border-destructive/30 bg-destructive/5"
                    : "border-border bg-muted/30",
              )}
            >
              <div className="flex items-start gap-2.5">
                {!context.allergiesLoaded && context.patientProfileId ? (
                  <AlertTriangle
                    className="mt-0.5 size-4 shrink-0 text-warning"
                    aria-hidden
                  />
                ) : hasAllergyAlert ? (
                  <ShieldAlert
                    className="mt-0.5 size-4 shrink-0 text-destructive"
                    aria-hidden
                  />
                ) : null}
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p
                    className={cn(
                      "text-xs font-semibold tracking-wide uppercase",
                      !context.allergiesLoaded && context.patientProfileId
                        ? "text-warning"
                        : hasAllergyAlert
                          ? "text-destructive"
                          : "text-muted-foreground",
                    )}
                  >
                    Dị ứng
                  </p>
                  <p className="text-sm leading-relaxed break-words text-foreground">
                    {!context.allergiesLoaded && context.patientProfileId
                      ? "Chưa đọc được dị ứng, hỏi bệnh nhân trước khi chỉ định"
                      : context.allergies || "Chưa ghi nhận"}
                  </p>
                </div>
              </div>
            </div>

            {/* Tiền sử bệnh: gọn 2 dòng + nút Xem thêm / Thu gọn khi dài */}
            <div className="rounded-lg border bg-muted/30 px-3.5 py-2.5 md:col-span-7">
              <div className="flex items-start gap-2.5">
                <History
                  className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                  aria-hidden
                />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                      Tiền sử bệnh
                    </p>
                    {isLongHistory ? (
                      <button
                        type="button"
                        onClick={() => setHistoryExpanded((v) => !v)}
                        className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-primary hover:underline"
                      >
                        {historyExpanded ? (
                          <>
                            Thu gọn
                            <ChevronUp className="size-3.5" aria-hidden />
                          </>
                        ) : (
                          <>
                            Xem thêm
                            <ChevronDown className="size-3.5" aria-hidden />
                          </>
                        )}
                      </button>
                    ) : null}
                  </div>
                  <p
                    className={cn(
                      "text-sm leading-relaxed break-words text-foreground",
                      !historyExpanded && isLongHistory && "line-clamp-2",
                    )}
                  >
                    {medicalHistory || "Chưa ghi nhận"}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
