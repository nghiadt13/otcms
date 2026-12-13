"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { publicButtonClass } from "@/components/brand/publicButtonStyles";
import { PortalPageHeader } from "@/components/patient/PortalPageHeader";
import { PATIENT_ROUTES } from "@/lib/routes/patientRoutes";
import { CreateProfileForm } from "./CreateProfileForm";

// Trang "Thêm thành viên": tạo hồ sơ mới hoặc gắn hồ sơ đã có cho người thân.
export function NewPatientProfileScreen() {
  const router = useRouter();

  return (
    <>
      <PortalPageHeader
        actions={
          <Link
            className={publicButtonClass("secondary")}
            href={PATIENT_ROUTES.profiles}
          >
            Quay lại
          </Link>
        }
        description="Tạo hồ sơ mới hoặc gắn hồ sơ đã có cho người thân."
        title="Thêm thành viên"
      />
      <div className="space-y-10 rounded-xl border border-border bg-card p-5 shadow-xs md:p-8">
        <CreateProfileForm
          onCreated={(profileId) =>
            router.push(PATIENT_ROUTES.profileDetail(profileId))
          }
        />
      </div>
    </>
  );
}
