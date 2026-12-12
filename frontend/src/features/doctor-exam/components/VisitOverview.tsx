"use client";

import { ArrowRight, CircleCheck, CircleDashed, CircleDot } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { DetailList } from "@/components/admin/DetailList";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime } from "@/lib/format/formatDate";
import { doctorVisitHref } from "@/lib/routes/doctorRoutes";
import { cn } from "@/lib/utils";
import {
  useAdvice,
  useExamination,
  useOrders,
  usePrescription,
} from "../hooks/useDoctorData";
import {
  examinationStep,
  ordersStep,
  treatmentStep,
  type StepState,
  type StepSummary,
} from "../schema/visitProgress";
import { doctorErrorMessage } from "../schema/doctorErrors";
import type { VisitContext } from "../types/doctorExam";
import { OrderStatusBadge, TodayStatusBadge } from "./doctorStatus";
import { useVisitWorkspace } from "./VisitWorkspaceProvider";

const STATE_ICON = {
  TODO: CircleDashed,
  IN_PROGRESS: CircleDot,
  DONE: CircleCheck,
} satisfies Record<StepState, typeof CircleDot>;

const STATE_LABEL: Record<StepState, string> = {
  TODO: "Chưa làm",
  IN_PROGRESS: "Đang làm",
  DONE: "Đã xong",
};

function Step({
  title,
  step,
  href,
  action,
  disabled = false,
}: {
  title: string;
  step: StepSummary | undefined;
  href: string;
  action: string;
  disabled?: boolean;
}) {
  if (!step) return <Skeleton className="h-16 w-full" />;
  const Icon = STATE_ICON[step.state];
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-4">
      <Icon
        aria-hidden
        className={cn(
          "size-5 shrink-0",
          step.state === "DONE" ? "text-success" : "text-muted-foreground",
        )}
      />
      <div className="min-w-0 flex-1 basis-60">
        <p className="font-medium">{title}</p>
        <p className="text-sm text-muted-foreground">{step.summary}</p>
      </div>
      <StatusBadge
        tone={
          step.state === "DONE"
            ? "success"
            : step.state === "IN_PROGRESS"
              ? "info"
              : "neutral"
        }
      >
        {STATE_LABEL[step.state]}
      </StatusBadge>
      {disabled ? (
        <button
          type="button"
          disabled
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          {action}
          <ArrowRight aria-hidden />
        </button>
      ) : (
        <Link
          href={href}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          {action}
          <ArrowRight aria-hidden />
        </Link>
      )}
    </li>
  );
}

/** Bước có dữ liệu tải lỗi: hiện lý do thay vì khung chờ vô tận (ví dụ 403 khi chưa bắt đầu khám). */
function failed(remote: { error?: unknown }): StepSummary | undefined {
  return remote.error
    ? {
        state: "TODO",
        summary: `Chưa đọc được: ${doctorErrorMessage(remote.error)}`,
      }
    : undefined;
}

function stepOf<T>(
  remote: { data?: T; error?: unknown },
  build: (data: T) => StepSummary,
): StepSummary | undefined {
  return (
    failed(remote) ??
    (remote.data === undefined ? undefined : build(remote.data))
  );
}

export function VisitOverview() {
  const { visitId, context } = useVisitWorkspace();
  return context?.status === "COMPLETED" ? (
    <CompletedVisitOverview visitId={visitId} context={context} />
  ) : (
    <VisitProgressOverview visitId={visitId} />
  );
}

function CompletedVisitOverview({
  visitId,
  context,
}: {
  visitId: string;
  context: VisitContext;
}) {
  return (
    <>
      <PageHeader
        title="Tổng quan lượt khám"
        description="Thông tin của lượt khám đã hoàn tất."
      />
      <section
        aria-labelledby="completed-visit-title"
        className="space-y-4 rounded-xl border bg-card p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center gap-3">
          <h2
            id="completed-visit-title"
            className="flex items-center gap-2 text-lg font-semibold"
          >
            <CircleCheck aria-hidden className="size-5 shrink-0 text-primary" />
            Tóm tắt lượt khám
          </h2>
          <TodayStatusBadge status="COMPLETED" />
        </div>
        <DetailList
          items={[
            { label: "Bệnh nhân", value: context.patientName },
            { label: "Dịch vụ", value: context.serviceName },
            {
              label: "Hình thức tiếp nhận",
              value: context.source
                ? context.source === "BOOKED"
                  ? "Đặt hẹn"
                  : "Vãng lai"
                : null,
            },
            {
              label: "Thời gian lượt khám",
              value: context.scheduledAt ? (
                <time dateTime={context.scheduledAt} className="tabular-nums">
                  {formatDateTime(context.scheduledAt)}
                </time>
              ) : null,
            },
          ]}
        />
        <div className="border-t pt-4">
          <Link
            href={doctorVisitHref(visitId, "examination")}
            className={buttonVariants({ className: "h-10" })}
          >
            Xem phiếu kết quả
            <ArrowRight aria-hidden />
          </Link>
        </div>
      </section>
    </>
  );
}

function VisitProgressOverview({ visitId }: { visitId: string }) {
  const examination = useExamination(visitId);
  const orders = useOrders(visitId);
  const advice = useAdvice(visitId);
  const prescription = usePrescription(visitId);
  const href = (section: string) => doctorVisitHref(visitId, section);
  const examStep = stepOf(examination, examinationStep);
  const orderStep = stepOf(orders, ordersStep);
  const treatmentSummary =
    failed(advice) ??
    failed(prescription) ??
    (advice.data !== undefined && prescription.data !== undefined
      ? treatmentStep(advice.data, prescription.data)
      : undefined);
  const examDone = examStep?.state === "DONE";
  const ordersDone = orderStep?.state === "DONE";
  const treatmentDone = treatmentSummary?.state === "DONE";

  return (
    <>
      <PageHeader
        title="Tổng quan lượt khám"
        description="Tiến trình khám của bệnh nhân này và lối vào từng bước."
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section
          aria-labelledby="progress-title"
          className="rounded-lg border bg-card px-5"
        >
          <h2 id="progress-title" className="sr-only">
            Các bước của lượt khám
          </h2>
          <ul className="divide-y">
            <Step
              title="Ghi nhận khám và chẩn đoán"
              step={examStep}
              href={href(examDone ? "paraclinical" : "examination")}
              action={examDone ? "Cận lâm sàng" : "Khám bệnh"}
            />
            <Step
              title="Cận lâm sàng"
              step={orderStep}
              href={href(ordersDone ? "treatment" : "paraclinical")}
              action={ordersDone ? "Điều trị" : "Chỉ định"}
            />
            <Step
              title="Hướng điều trị và đơn thuốc"
              step={treatmentSummary}
              href={href(treatmentDone ? "closing" : "treatment")}
              action={treatmentDone ? "Hoàn tất lượt khám" : "Điều trị"}
            />
            <Step
              title="Hoàn tất lượt khám"
              step={{
                state: "TODO",
                summary: treatmentDone
                  ? "Kiểm tra điều kiện rồi hoàn tất khám."
                  : "Hoàn thành hướng điều trị và đơn thuốc trước.",
              }}
              href={href("closing")}
              action="Hoàn tất"
              disabled={!treatmentDone}
            />
          </ul>
        </section>

        <section
          aria-labelledby="orders-title"
          className="rounded-lg border bg-card p-5"
        >
          <h2 id="orders-title" className="text-lg font-semibold">
            Trạng thái chỉ định
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Chỉ hiện trạng thái; kết quả xem ở tab Cận lâm sàng.
          </p>
          {orders.error ? (
            <p role="alert" className="mt-4 text-sm text-destructive">
              Chưa tải được trạng thái chỉ định.
            </p>
          ) : orders.data === undefined ? (
            <Skeleton className="mt-4 h-20 w-full" />
          ) : orders.data.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">
              Chưa có chỉ định nào.
            </p>
          ) : (
            <ul className="mt-3 divide-y">
              {orders.data.map((order) => (
                <li
                  key={order.id}
                  className="flex items-center justify-between gap-3 py-2.5"
                >
                  <span className="min-w-0 truncate text-sm">
                    {order.serviceName}
                  </span>
                  <OrderStatusBadge order={order} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
