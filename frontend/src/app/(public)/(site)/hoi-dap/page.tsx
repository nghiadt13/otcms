import type { Metadata } from "next";
import { publicContainerClass } from "@/components/brand/publicLayout";
import { ClinicFaqPage } from "@/features/clinic-website/components/ClinicFaqPage";

export const metadata: Metadata = {
  title: "Hỏi đáp & Hướng dẫn sử dụng | OTCMS",
  description:
    "Hướng dẫn đặt lịch khám, đổi/hủy lịch, thanh toán trực tuyến payOS và xử lý các sự cố cơ bản tại Phòng khám chấn thương chỉnh hình.",
};

export default function ClinicFaqRoutePage() {
  return (
    <div className={`${publicContainerClass} py-8 sm:py-10 lg:py-12`}>
      <ClinicFaqPage />
    </div>
  );
}
