"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import {
  PersonalAreaShell,
  type PersonalAreaPerson,
} from "@/components/patient/PersonalAreaShell";
import { useMyAccount } from "@/features/my-account/hooks/useMyAccount";
import { SEX_LABELS } from "@/features/patient-profiles/components/profileOptions";
import { useOwnPatientProfile } from "@/features/patient-profiles/hooks/useOwnPatientProfile";
import { isoToDateOfBirthText } from "@/features/patient-profiles/schema/dateOfBirthText";
import { PATIENT_ROUTES } from "@/lib/routes/patientRoutes";

// Các màn gốc của menu "khu cá nhân" (cột trái của `PersonalAreaShell`). Đặt khung ở layout để
// bấm qua lại giữa các mục vẫn giữ nguyên menu trái, nội dung mới chỉ thay ở cột phải. Một số màn
// chi tiết thuộc khu cá nhân (lượt khám, kết quả, study, đơn thuốc và thanh toán) cũng giữ khung.
const AREA_PATHS: ReadonlySet<string> = new Set([
  PATIENT_ROUTES.account,
  PATIENT_ROUTES.accountPassword,
  PATIENT_ROUTES.profiles,
  PATIENT_ROUTES.appointments,
  PATIENT_ROUTES.visits,
  PATIENT_ROUTES.results,
  PATIENT_ROUTES.visitHistory,
  PATIENT_ROUTES.images,
  PATIENT_ROUTES.reviews,
  PATIENT_ROUTES.prescriptions,
  PATIENT_ROUTES.payments,
  PATIENT_ROUTES.paymentHistory,
  PATIENT_ROUTES.notifications,
]);

// Ghép hai nguồn ở đây vì feature không import nhau: tài khoản (ảnh, email) từ `my-account`,
// họ tên, giới tính, ngày sinh từ hồ sơ "Bản thân" của `patient-profiles`.
export function PortalAreaFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isResultDemo =
    process.env.NODE_ENV === "development" &&
    pathname === `${PATIENT_ROUTES.results}/demo`;
  // Chi tiết lượt khám, kết quả, study và đơn thuốc cũng nằm trong khung như màn danh sách.
  const isVisitDetail = pathname.startsWith(`${PATIENT_ROUTES.visits}/`);
  const isResultDetail = pathname.startsWith(`${PATIENT_ROUTES.results}/`);
  const isImageDetail = pathname.startsWith(`${PATIENT_ROUTES.images}/`);
  const isReviewDetail = pathname.startsWith(`${PATIENT_ROUTES.reviews}/`);
  const isPrescriptionDetail = pathname.startsWith(
    `${PATIENT_ROUTES.prescriptions}/`,
  );
  const isPaymentDetail = pathname.startsWith(`${PATIENT_ROUTES.payments}/`);
  const isProfileHistory =
    pathname.startsWith(`${PATIENT_ROUTES.profiles}/`) &&
    pathname.endsWith("/history");
  // Chi tiết lịch hẹn (/portal/appointments/{id}, nơi huỷ lịch) cũng giữ menu trái; form đặt lịch
  // (/portal/appointments/new) vẫn là màn riêng một cột.
  const isAppointmentDetail =
    pathname.startsWith(`${PATIENT_ROUTES.appointments}/`) &&
    pathname !== PATIENT_ROUTES.newAppointment;
  const needsOuterBox =
    pathname === PATIENT_ROUTES.accountPassword ||
    isVisitDetail ||
    pathname === PATIENT_ROUTES.images ||
    isImageDetail ||
    pathname === PATIENT_ROUTES.paymentResult ||
    pathname.startsWith(`${PATIENT_ROUTES.paymentHistory}/`);

  return AREA_PATHS.has(pathname) ||
    isResultDemo ||
    isVisitDetail ||
    isResultDetail ||
    isImageDetail ||
    isReviewDetail ||
    isPrescriptionDetail ||
    isPaymentDetail ||
    isProfileHistory ||
    isAppointmentDetail ? (
    <AreaShellWithPerson boxed={needsOuterBox}>{children}</AreaShellWithPerson>
  ) : (
    children
  );
}

// `boxed`: chỉ bọc thẻ trắng ở cột phải cho những màn chưa tự có khung thẻ (đổi mật khẩu,
// tiến độ lượt khám, phiếu thu, hình ảnh). Các màn đã tự chia thẻ không bọc thêm để tránh
// khung lồng khung.
function AreaShellWithPerson({
  boxed,
  children,
}: {
  boxed: boolean;
  children: ReactNode;
}) {
  const { account } = useMyAccount();
  const own = useOwnPatientProfile();

  // Tài khoản nhân viên không có khu này; màn con tự báo, không vẽ menu bệnh nhân.
  if (account?.kind === "STAFF") return <>{children}</>;

  const detail = own.state.status === "ready" ? own.state.detail : null;
  const person: PersonalAreaPerson = account
    ? {
        name: detail?.fullName ?? account.displayName,
        avatarUrl: account.avatarUrl,
        subtitle: detail
          ? `${SEX_LABELS[detail.sex]}, ${isoToDateOfBirthText(detail.dateOfBirth)}`
          : account.email,
      }
    : null;

  return (
    <PersonalAreaShell person={person}>
      {boxed ? (
        <div className="rounded-xl border border-border bg-card p-5 shadow-xs sm:p-8">
          {children}
        </div>
      ) : (
        children
      )}
    </PersonalAreaShell>
  );
}
