"use client";

import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Clock,
  History,
  Info,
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
        className="mb-4 h-32 w-full rounded-xl"
      />
    );
  if (error || !context)
    return (
      <Alert variant="destructive" className="mb-4 rounded-xl">
        <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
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
  const missingAllergies = !context.allergiesLoaded && context.patientProfileId;
  const AllergyIcon = missingAllergies
    ? AlertTriangle
    : hasAllergyAlert
      ? ShieldAlert
      : Info;
  const medicalHistory = context.medicalHistory?.trim() || "";
  const isLongHistory = medicalHistory.length > LONG_HISTORY_THRESHOLD;

  return (
    <Card
      className="@container mb-4 border border-primary/20 py-0 ring-0"
      aria-label="Thông tin bệnh nhân của lượt khám"
    >
      <CardContent className="space-y-4 p-4 @3xl:p-5">
        <div className="grid gap-3 @2xl:grid-cols-[minmax(0,1fr)_auto] @2xl:items-start">
          <div className="flex min-w-0 items-start gap-3">
            <span
              aria-hidden
              className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary/10 font-semibold text-primary"
            >
              {initials(context.patientName)}
            </span>
            <div className="min-w-0 flex-1 space-y-1 wrap-anywhere">
              <h2 className="text-xl font-semibold tracking-tight">
                {context.patientName ?? "Chưa tải được tên bệnh nhân"}
              </h2>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                {context.patientCode ? (
                  <span>
                    Mã bệnh nhân{" "}
                    <span className="font-medium text-primary tabular-nums">
                      {context.patientCode}
                    </span>
                  </span>
                ) : null}
                {demographics.length > 0 ? (
                  <span>{demographics.join(" · ")}</span>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                {context.serviceName ? (
                  <span className="inline-flex min-w-0 items-start gap-1.5">
                    <Stethoscope
                      className="mt-0.5 size-4 shrink-0 text-primary"
                      aria-hidden
                    />
                    <span>{context.serviceName}</span>
                  </span>
                ) : null}
                {context.scheduledAt ? (
                  <time
                    dateTime={context.scheduledAt}
                    className="inline-flex items-center gap-1.5 font-medium text-primary tabular-nums"
                  >
                    <Clock className="size-4" aria-hidden />
                    {formatTime(context.scheduledAt)}
                  </time>
                ) : null}
                {demographics.length === 0 && !context.patientCode ? (
                  <span>
                    Tuổi, giới tính và mã bệnh nhân chưa có từ hệ thống
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 @2xl:justify-end @2xl:border-0 @2xl:pt-0">
            {context.status ? (
              <TodayStatusBadge status={context.status} />
            ) : null}
            {canStart ? (
              <Button
                className="h-11"
                onClick={start}
                disabled={starting || loading}
              >
                <PlayCircle aria-hidden />
                {starting ? "Đang bắt đầu..." : "Bắt đầu khám"}
              </Button>
            ) : null}
          </div>
        </div>

        {context.status !== "COMPLETED" && (
          <div className="grid gap-3 border-t pt-4 @2xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            {/* Dị ứng: luôn hiển thị đầy đủ 100% để bác sĩ không bỏ sót */}
            <div
              className={cn(
                "min-w-0 rounded-lg border p-3",
                missingAllergies
                  ? "border-warning/40 bg-warning-soft/70"
                  : hasAllergyAlert
                    ? "border-destructive/30 bg-destructive/5"
                    : "border-border bg-muted/30",
              )}
            >
              <div
                className="flex items-start gap-2.5"
                role={missingAllergies || hasAllergyAlert ? "alert" : undefined}
              >
                <AllergyIcon
                  aria-hidden
                  className={cn(
                    "mt-0.5 size-5 shrink-0",
                    missingAllergies
                      ? "text-warning"
                      : hasAllergyAlert
                        ? "text-destructive"
                        : "text-primary",
                  )}
                />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p
                    className={cn(
                      "text-sm font-semibold",
                      missingAllergies
                        ? "text-warning"
                        : hasAllergyAlert
                          ? "text-destructive"
                          : "text-foreground",
                    )}
                  >
                    Dị ứng
                  </p>
                  <p className="text-sm leading-relaxed wrap-anywhere text-foreground">
                    {missingAllergies
                      ? "Chưa đọc được dị ứng, hỏi bệnh nhân trước khi chỉ định"
                      : context.allergies || "Chưa ghi nhận"}
                  </p>
                </div>
              </div>
            </div>

            {/* Tiền sử bệnh: gọn 2 dòng + nút Xem thêm / Thu gọn khi dài */}
            <div className="min-w-0 rounded-lg border bg-muted/30 p-3">
              <div className="flex items-start gap-2.5">
                <History
                  className="mt-0.5 size-5 shrink-0 text-primary"
                  aria-hidden
                />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold">Tiền sử bệnh</p>
                    {isLongHistory ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-expanded={historyExpanded}
                        onClick={() => setHistoryExpanded((v) => !v)}
                        className="text-primary"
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
                      </Button>
                    ) : null}
                  </div>
                  <p
                    className={cn(
                      "text-sm leading-relaxed wrap-anywhere text-foreground",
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
