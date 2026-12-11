import type { ComponentType } from "react";
import {
  Activity,
  AlertTriangle,
  CalendarCheck,
  HeartPulse,
  Home,
} from "lucide-react";
import { injurySideLabel } from "@/lib/domain/injuryLabels";
import { formatDate } from "@/lib/format/formatDate";
import type { ExaminationSection, Icd10Ref } from "../types/examinationResult";
import { ResultFieldList } from "./ResultFieldList";

function AdviceSection({
  icon: Icon,
  title,
  content,
}: {
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  title: string;
  content: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-3.5">
      <div className="flex items-center gap-2 text-foreground">
        <Icon aria-hidden={true} className="size-4 shrink-0 text-primary" />
        <h4 className="text-sm font-semibold">{title}</h4>
      </div>
      <p className="mt-1.5 whitespace-pre-line text-base leading-relaxed text-foreground">
        {content}
      </p>
    </div>
  );
}

function DiagnosisList({ items, empty }: { items: Icd10Ref[]; empty: string }) {
  if (items.length === 0) return empty;
  return (
    <ul className="space-y-1.5">
      {items.map((item) => (
        <li key={item.code}>
          <span className="inline-block rounded-md border border-primary/20 bg-card px-2 py-0.5 text-sm font-semibold text-primary tabular-nums">
            {item.code}
          </span>
          {item.title ? <span className="ml-2">{item.title}</span> : null}
        </li>
      ))}
    </ul>
  );
}

/** Khối "Kết quả khám": lý do, triệu chứng, khám lâm sàng, chẩn đoán, hướng điều trị, lời dặn, tái khám. */
export function ExaminationBlock({
  examination,
}: {
  examination: ExaminationSection;
}) {
  const injury = [
    examination.injuryBodySite,
    injurySideLabel(examination.injurySide),
    examination.injuryMechanism,
    examination.injuryDescription,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-primary/15 bg-secondary px-3 py-3 text-secondary-foreground sm:px-4">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 className="text-base font-semibold">Chẩn đoán chính</h3>
          <span className="text-sm font-medium text-primary">ICD-10</span>
        </div>
        <div className="mt-1.5 wrap-break-word text-base">
          <DiagnosisList items={examination.primaryDiagnoses} empty="Chưa có" />
        </div>
      </div>

      <ResultFieldList
        items={[
          {
            label: "Chẩn đoán kèm theo",
            value: (
              <DiagnosisList
                items={examination.secondaryDiagnoses}
                empty="Không có"
              />
            ),
          },
        ]}
      />

      <div className="space-y-2.5 border-t pt-3">
        <h3 className="text-base font-semibold">Thông tin thăm khám</h3>
        <ResultFieldList
          columns={2}
          items={[
            { label: "Lý do khám", value: examination.reason },
            { label: "Triệu chứng", value: examination.symptoms },
            { label: "Khám lâm sàng", value: examination.findings },
            { label: "Chấn thương", value: injury || "Chưa ghi nhận" },
          ]}
        />
      </div>

      <div className="space-y-3 border-t pt-3">
        <h3 className="text-base font-semibold">Điều trị và theo dõi</h3>
        <ResultFieldList
          items={[
            { label: "Hướng điều trị", value: examination.treatmentDirection },
          ]}
        />

        {(() => {
          const structured = [
            {
              key: "homeCareAdvice",
              icon: Home,
              title: "Chăm sóc tại nhà",
              content: examination.homeCareAdvice?.trim(),
            },
            {
              key: "activityAdvice",
              icon: Activity,
              title: "Vận động và sinh hoạt",
              content: examination.activityAdvice?.trim(),
            },
            {
              key: "rehabilitationAdvice",
              icon: HeartPulse,
              title: "Phục hồi chức năng",
              content: examination.rehabilitationAdvice?.trim(),
            },
          ].filter((item): item is typeof item & { content: string } =>
            Boolean(item.content),
          );
          const warning = examination.warningSigns?.trim();
          const hasStructured = structured.length > 0 || Boolean(warning);

          if (!hasStructured) {
            return (
              <ResultFieldList
                items={[{ label: "Lời dặn", value: examination.advice }]}
              />
            );
          }

          return (
            <div className="grid gap-3">
              {structured.map(({ key, icon, title, content }) => (
                <AdviceSection
                  key={key}
                  icon={icon}
                  title={title}
                  content={content}
                />
              ))}
              {warning ? (
                <aside
                  aria-label="Dấu hiệu cần quay lại khám"
                  className="rounded-xl border border-warning/25 bg-warning-soft p-3.5 text-warning"
                >
                  <div className="flex items-center gap-2">
                    <AlertTriangle aria-hidden className="size-4 shrink-0" />
                    <h4 className="text-sm font-semibold">
                      Dấu hiệu cần quay lại khám
                    </h4>
                  </div>
                  <p className="mt-1.5 whitespace-pre-line text-base leading-relaxed">
                    {warning}
                  </p>
                </aside>
              ) : null}
            </div>
          );
        })()}

        <div className="flex items-start gap-2.5 rounded-xl border border-primary/15 bg-secondary/60 px-3.5 py-3 text-secondary-foreground">
          <CalendarCheck
            aria-hidden
            className="mt-0.5 size-5 shrink-0 text-primary"
          />
          <div className="min-w-0 space-y-1 wrap-break-word text-base">
            <h4 className="font-semibold">Tái khám</h4>
            {examination.followUpDate ? (
              <time
                dateTime={examination.followUpDate}
                className="block font-medium tabular-nums"
              >
                {formatDate(examination.followUpDate)}
              </time>
            ) : null}
            {examination.followUpRecommendation?.trim() ||
            examination.followUpNote?.trim() ? (
              <p className="whitespace-pre-line text-sm leading-relaxed text-foreground">
                {examination.followUpRecommendation?.trim() ||
                  examination.followUpNote?.trim()}
              </p>
            ) : !examination.followUpDate ? (
              <p>Không hẹn tái khám</p>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
