import type { Metadata } from "next";
import { MyAccountProfile } from "@/features/my-account/components/MyAccountProfile";
import { DoctorIntroductionForm } from "@/features/staff-profiles/components/DoctorIntroductionForm";

const title = "Quản lý tài khoản";

export const metadata: Metadata = { title };

export default function DoctorAccountPage() {
  return (
    <div className="mx-auto w-full min-w-0 max-w-5xl space-y-4">
      <MyAccountProfile title={title} variant="doctor" />
      <DoctorIntroductionForm />
    </div>
  );
}
