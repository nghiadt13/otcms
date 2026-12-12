"use client";

import { ChevronRight } from "lucide-react";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { CurrentDateTime } from "@/components/shell/CurrentDateTime";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { NotificationBell } from "@/features/notifications/components/NotificationBell";
import { DOCTOR_ROUTES } from "@/lib/routes/doctorRoutes";
import { doctorRecordHref } from "@/features/notifications/utils/notificationRecordLinks";
import { findActiveBreadcrumb, findActiveNavItem } from "../doctorNavigation";
import {
  findVisitBreadcrumb,
  findVisitNavItem,
  parseVisitPath,
} from "../doctorVisitNavigation";

export function DoctorHeader({ extra }: { extra?: ReactNode }) {
  const pathname = usePathname();
  const visit = parseVisitPath(pathname);
  const breadcrumb =
    findVisitBreadcrumb(pathname) ?? findActiveBreadcrumb(pathname);
  const BreadcrumbIcon = visit
    ? findVisitNavItem(visit.section)?.icon
    : findActiveNavItem(pathname)?.icon;

  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4">
      <SidebarTrigger className="-ml-1 shrink-0 text-muted-foreground [&_svg:not([class*='size-'])]:size-4.5 [&_svg]:[stroke-width:1.75]" />
      <Separator orientation="vertical" className="mr-2 h-4" />

      <nav
        aria-label="Breadcrumb"
        className="flex min-w-0 items-center text-sm"
      >
        <ol className="flex min-w-0 items-center gap-1.5 text-xs sm:text-sm">
          {breadcrumb ? (
            <>
              <li className="hidden shrink-0 items-center text-muted-foreground sm:inline-flex">
                <span>{breadcrumb.groupLabel}</span>
              </li>
              <li
                className="hidden shrink-0 items-center text-muted-foreground sm:inline-flex"
                aria-hidden="true"
              >
                <ChevronRight className="size-4.5" strokeWidth={1.75} />
              </li>
              <li
                className="flex min-w-0 items-center gap-1.5 font-medium text-foreground"
                aria-current="page"
              >
                {BreadcrumbIcon ? (
                  <BreadcrumbIcon
                    aria-hidden
                    className="size-4.5 shrink-0 text-primary"
                    strokeWidth={1.75}
                  />
                ) : null}
                <span className="truncate">{breadcrumb.itemTitle}</span>
              </li>
            </>
          ) : (
            <li
              className="flex items-center font-medium text-foreground"
              aria-current="page"
            >
              <span>Bác sĩ</span>
            </li>
          )}
        </ol>
      </nav>

      <div className="ml-auto flex shrink-0 items-center gap-3">
        {extra}
        <CurrentDateTime />
        <Separator orientation="vertical" className="h-4" />
        <NotificationBell
          allNotificationsHref={DOCTOR_ROUTES.notifications}
          resolveRecordHref={doctorRecordHref}
          iconClassName="size-4.5 text-muted-foreground group-hover/button:text-primary group-aria-expanded/button:text-primary [stroke-width:1.75]"
        />
      </div>
    </header>
  );
}
