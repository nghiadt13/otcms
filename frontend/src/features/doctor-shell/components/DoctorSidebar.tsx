"use client";

import { ArrowLeft } from "lucide-react";
import { OtcmsBrandMark } from "@/components/brand/OtcmsBrandMark";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { SidebarNavGroup } from "@/components/shell/SidebarNavGroup";
import { DOCTOR_ROUTES } from "@/lib/routes/doctorRoutes";
import { cn } from "@/lib/utils";
import { doctorNavGroups, findActiveNavItem } from "../doctorNavigation";
import {
  buildVisitSidebarGroups,
  parseVisitPath,
  visitHref,
} from "../doctorVisitNavigation";
import { DoctorAccountMenu } from "./DoctorAccountMenu";

export function DoctorSidebar() {
  const pathname = usePathname();
  // Mở một lượt khám thì sidebar đổi sang các màn của lượt khám đó (R3, màn 8–27).
  const visit = parseVisitPath(pathname);
  const groups = visit
    ? buildVisitSidebarGroups(visit.visitId)
    : doctorNavGroups;
  const activeHref = visit
    ? visitHref(visit.visitId, visit.section)
    : findActiveNavItem(pathname)?.href;
  // Trạng thái do người dùng tự bấm; chưa bấm thì mọi nhóm mặc định mở.
  const [userOpen, setUserOpen] = useState<Record<string, boolean>>({});

  const isGroupOpen = (label: string) => userOpen[label] ?? true;

  const handleOpenChange = (label: string, open: boolean) =>
    setUserOpen((current) => ({ ...current, [label]: open }));

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              render={<Link href={DOCTOR_ROUTES.dashboard} />}
              tooltip="OTCMS Bác sĩ"
            >
              <OtcmsBrandMark className="size-8" />
              <span className="grid flex-1 text-left leading-tight">
                <span className="truncate font-semibold">OTCMS</span>
                <span className="truncate text-xs text-muted-foreground">
                  Bác sĩ chỉnh hình
                </span>
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent
        className={cn(
          "[&_[data-sidebar=menu-button]>svg]:size-4.5 [&_[data-sidebar=menu-button]>svg]:[stroke-width:1.75]",
          "[&_[data-sidebar=menu-button]:not([data-active])>svg]:text-muted-foreground [&_[data-sidebar=menu-button][data-active]>svg]:text-primary",
          "[&_[data-sidebar=menu-button][data-active]]:bg-primary/10 [&_[data-sidebar=menu-button][data-active]:hover]:bg-primary/15",
          "group-data-[collapsible=icon]:[&_[data-sidebar=menu-button]]:justify-center group-data-[collapsible=icon]:[&_[data-sidebar=menu-button]>span]:sr-only",
        )}
      >
        {visit ? (
          <SidebarMenu className="px-2 pt-2">
            <SidebarMenuItem>
              <SidebarMenuButton
                render={<Link href={DOCTOR_ROUTES.todayPatients} />}
                tooltip="Về bệnh nhân hôm nay"
              >
                <ArrowLeft aria-hidden />
                <span>Bệnh nhân hôm nay</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        ) : null}
        {groups.map((group) => (
          <SidebarNavGroup
            key={group.label}
            group={group}
            activeHref={activeHref}
            open={isGroupOpen(group.label)}
            onOpenChange={(open) => handleOpenChange(group.label, open)}
          />
        ))}
      </SidebarContent>

      <SidebarFooter>
        <DoctorAccountMenu />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
