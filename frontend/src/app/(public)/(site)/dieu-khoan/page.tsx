import type { Metadata } from "next";
import { publicContainerClass } from "@/components/brand/publicLayout";
import { ClinicTermsPage } from "@/features/clinic-website/components/ClinicTermsPage";

export const metadata: Metadata = {
  title: "Điều khoản phòng khám | OTCMS",
  description:
    "Quy định về đặt lịch, đổi lịch, hủy lịch, thanh toán và hoàn phí tại Phòng khám chấn thương chỉnh hình.",
};

export default function ClinicTermsRoutePage() {
  return (
    <div className={`${publicContainerClass} py-8 sm:py-10 lg:py-12`}>
      <ClinicTermsPage />
    </div>
  );
}
