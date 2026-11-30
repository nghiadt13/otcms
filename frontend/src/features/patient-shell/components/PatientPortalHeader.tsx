"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { OtcmsLogo } from "@/components/brand/OtcmsLogo";
import { publicButtonClass } from "@/components/brand/publicButtonStyles";
import { publicContainerClass } from "@/components/brand/publicLayout";
import { useCurrentAccount } from "@/hooks/useCurrentAccount";
import { useAccountAvatarUrl } from "@/hooks/useAccountAvatarUrl";
import { PATIENT_ROUTES } from "@/lib/routes/patientRoutes";
import { cn } from "@/lib/utils";
import {
  PATIENT_ACCOUNT_LINKS,
  PATIENT_NAV_ITEMS,
  groupPatientNavItems,
} from "../patientNavigation";
import { PatientAccountMenu } from "./PatientAccountMenu";
import { PatientPortalNav, type PatientSiteLink } from "./PatientPortalNav";

// Header bệnh nhân: logo, thông báo và tài khoản ở hàng trên; mobile đặt các lối tắt khám bệnh
// thành một dải riêng bên dưới. Desktop giữ các link giới thiệu nằm cạnh logo. Tên lấy từ
// backend (`GET /api/v1/me`).
export function PatientPortalHeader({
  notificationSlot,
  siteLinks,
}: {
  notificationSlot?: ReactNode;
  /** Link trang giới thiệu (cùng danh sách menu trang chủ), do layout truyền vào. */
  siteLinks?: PatientSiteLink[];
}) {
  const pathname = usePathname();
  const current = useCurrentAccount();
  // Tên từ backend; trong lúc chờ (hiếm: cổng đã xác nhận trước khi vẽ header) dùng nhãn chung.
  const displayName =
    current.status === "signedIn" ? current.account.displayName : "Tài khoản";
  const accountEmail =
    current.status === "signedIn" ? current.account.email : undefined;
  const avatarUrl = useAccountAvatarUrl(
    current.status === "signedIn" ? current.account : null,
  );
  // Khách chưa đăng nhập chỉ vào được màn đặt lịch: thay menu khu bệnh nhân bằng Đăng nhập / Đăng ký.
  const guest = current.status === "anonymous";
  const isReviewPage =
    pathname === PATIENT_ROUTES.reviews ||
    pathname.startsWith(`${PATIENT_ROUTES.reviews}/`);
  return (
    <header className="sticky top-0 z-40 border-b bg-background/95 shadow-sm shadow-foreground/5 backdrop-blur">
      <div
        className={cn(
          publicContainerClass,
          "flex h-16 flex-nowrap items-center gap-2 px-3 py-2 sm:gap-3 sm:px-4 lg:h-20",
          isReviewPage && "max-sm:px-3",
        )}
      >
        <OtcmsLogo
          className="shrink-0 max-sm:gap-2 max-sm:[&_img]:size-10 max-sm:[&_span]:text-base max-sm:[&_span]:tracking-[0.12em]"
          tone="onLight"
        />

        {guest ? (
          <div className="ml-auto flex items-center gap-2">
            <Link className={publicButtonClass("secondary")} href="/login">
              Đăng nhập
            </Link>
            <Link className={publicButtonClass("secondary")} href="/register">
              Đăng ký
            </Link>
          </div>
        ) : (
          <>
            <div className="ml-8 hidden h-full xl:block">
              <PatientPortalNav
                compact={isReviewPage}
                groups={groupPatientNavItems(PATIENT_NAV_ITEMS)}
                siteLinks={siteLinks}
                variant="desktop"
              />
            </div>

            <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2 xl:ml-auto">
              {notificationSlot}
              {notificationSlot ? (
                <span aria-hidden className="h-7 w-px bg-border" />
              ) : null}
              <PatientAccountMenu
                displayName={displayName}
                email={accountEmail}
                avatarUrl={avatarUrl}
                links={PATIENT_ACCOUNT_LINKS}
              />
            </div>
          </>
        )}
      </div>
      {!guest ? (
        <div className="border-t bg-background xl:hidden">
          <div className={cn(publicContainerClass, "h-[4.5rem] px-2 py-1")}>
            <PatientPortalNav
              groups={groupPatientNavItems(PATIENT_NAV_ITEMS)}
              siteLinks={siteLinks}
              variant="mobile"
            />
          </div>
        </div>
      ) : null}
    </header>
  );
}
