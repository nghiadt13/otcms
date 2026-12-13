"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { PortalPageHeader } from "@/components/patient/PortalPageHeader";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type GuideStep = {
  number: string;
  title: string;
  description: string;
  accentClass: string;
  badgeClass: string;
};

const PREPAID_STEPS: GuideStep[] = [
  {
    number: "01",
    title: "Đến phòng khám đúng hẹn",
    description:
      "Có mặt trước giờ hẹn 15 phút. Mang theo CCCD/hộ chiếu và thẻ BHYT (nếu có).",
    accentClass: "border-r-4 border-r-primary",
    badgeClass: "border-primary/40 bg-primary/10 text-primary",
  },
  {
    number: "02",
    title: "Quét mã QR để check-in nhanh",
    description:
      "Vì bạn đã thanh toán phí khám trước, hãy mở chi tiết lịch hẹn và quét mã QR tại phòng khám để nhận STT vào thẳng phòng bác sĩ (không cần xếp hàng quầy lễ tân).",
    accentClass: "border-r-4 border-r-emerald-500",
    badgeClass: "border-emerald-500/40 bg-emerald-50 text-emerald-700",
  },
  {
    number: "03",
    title: "Khám bệnh với bác sĩ",
    description:
      "Theo dõi số thứ tự trên ứng dụng hoặc màn hình phòng khám và vào phòng bác sĩ khi đến lượt.",
    accentClass: "border-r-4 border-r-amber-500",
    badgeClass: "border-amber-500/40 bg-amber-50 text-amber-700",
  },
  {
    number: "04",
    title: "Thực hiện cận lâm sàng (nếu có)",
    description:
      "Nếu bác sĩ chỉ định xét nghiệm hoặc chẩn đoán hình ảnh, thanh toán trực tuyến hoặc tại quầy thu ngân rồi di chuyển đến phòng chỉ định.",
    accentClass: "border-r-4 border-r-sky-500",
    badgeClass: "border-sky-500/40 bg-sky-50 text-sky-700",
  },
  {
    number: "05",
    title: "Đọc kết quả & nhận đơn thuốc",
    description:
      "Quay lại phòng khám ban đầu để bác sĩ đọc kết quả, tư vấn và kê đơn thuốc (xem lại kết quả và đơn thuốc ngay trên cổng bệnh nhân).",
    accentClass: "border-r-4 border-r-coral",
    badgeClass: "border-coral/40 bg-coral-soft text-coral-strong",
  },
];

const POSTPAID_STEPS: GuideStep[] = [
  {
    number: "01",
    title: "Đến phòng khám đúng hẹn",
    description:
      "Có mặt trước giờ hẹn 15 phút. Mang theo CCCD/hộ chiếu và thẻ BHYT (nếu có).",
    accentClass: "border-r-4 border-r-primary",
    badgeClass: "border-primary/40 bg-primary/10 text-primary",
  },
  {
    number: "02",
    title: "Theo dõi STT & đến quầy lễ tân",
    description:
      "Theo dõi số thứ tự tiếp nhận trên ứng dụng. Khi được gọi tới quầy, đến quầy lễ tân để xác nhận hồ sơ, thanh toán phí khám và làm thủ tục check-in.",
    accentClass: "border-r-4 border-r-amber-500",
    badgeClass: "border-amber-500/40 bg-amber-50 text-amber-700",
  },
  {
    number: "03",
    title: "Nhận STT vào phòng bác sĩ",
    description:
      "Sau khi lễ tân hoàn tất tiếp nhận, bạn nhận số thứ tự phòng khám và chờ đến lượt vào khám với bác sĩ.",
    accentClass: "border-r-4 border-r-emerald-500",
    badgeClass: "border-emerald-500/40 bg-emerald-50 text-emerald-700",
  },
  {
    number: "04",
    title: "Thực hiện cận lâm sàng (nếu có)",
    description:
      "Nếu bác sĩ chỉ định xét nghiệm hoặc chẩn đoán hình ảnh, thanh toán trực tuyến hoặc tại quầy thu ngân rồi di chuyển đến phòng chỉ định.",
    accentClass: "border-r-4 border-r-sky-500",
    badgeClass: "border-sky-500/40 bg-sky-50 text-sky-700",
  },
  {
    number: "05",
    title: "Đọc kết quả & nhận đơn thuốc",
    description:
      "Quay lại phòng khám ban đầu để bác sĩ đọc kết quả, tư vấn và kê đơn thuốc (xem lại kết quả và đơn thuốc ngay trên cổng bệnh nhân).",
    accentClass: "border-r-4 border-r-coral",
    badgeClass: "border-coral/40 bg-coral-soft text-coral-strong",
  },
];

function StepList({ steps }: { steps: GuideStep[] }) {
  return (
    <ol className="space-y-3">
      {steps.map((step) => (
        <li
          key={step.number}
          className={`flex items-start gap-3.5 rounded-xl border bg-card p-4 shadow-2xs ${step.accentClass}`}
        >
          <span
            className={`flex size-10 shrink-0 items-center justify-center rounded-full border text-sm font-bold tabular-nums ${step.badgeClass}`}
          >
            {step.number}
          </span>
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-base font-semibold text-foreground">
              {step.title}
            </p>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {step.description}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}

function VisitGuideContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initial =
    searchParams.get("type") === "prepaid" ? "prepaid" : "postpaid";
  const [tab, setTab] = useState<"prepaid" | "postpaid">(initial);

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <button
          type="button"
          onClick={() => {
            if (typeof window !== "undefined" && window.history.length <= 1) {
              router.push("/portal");
              return;
            }
            router.back();
          }}
          className="inline-flex min-h-11 items-center gap-1 text-base font-medium text-primary underline-offset-4 hover:underline"
        >
          <ChevronLeft aria-hidden className="size-5" />
          Quay lại
        </button>
        <PortalPageHeader title="Quy trình khám bệnh" />
      </div>

      <Tabs
        value={tab}
        onValueChange={(value) =>
          setTab(value === "prepaid" ? "prepaid" : "postpaid")
        }
      >
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="prepaid">Đã thanh toán trước</TabsTrigger>
          <TabsTrigger value="postpaid">Thanh toán tại quầy</TabsTrigger>
        </TabsList>
        <TabsContent value="prepaid" className="mt-4">
          <StepList steps={PREPAID_STEPS} />
        </TabsContent>
        <TabsContent value="postpaid" className="mt-4">
          <StepList steps={POSTPAID_STEPS} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default function VisitGuidePage() {
  return (
    <Suspense
      fallback={
        <div className="p-4 text-sm text-muted-foreground">Đang tải...</div>
      }
    >
      <VisitGuideContent />
    </Suspense>
  );
}
