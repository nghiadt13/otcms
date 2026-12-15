"use client";
import { useState, type ReactNode } from "react";
import { OtcmsBrandMark } from "@/components/brand/OtcmsBrandMark";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Bell,
  CalendarClock,
  ChartColumn,
  HandCoins,
  Receipt,
  ScrollText,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import {
  SidebarProvider,
  Sidebar,
  SidebarHeader,
  SidebarContent,
  SidebarFooter,
  SidebarInset,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarTrigger,
  SidebarRail,
} from "@/components/ui/sidebar";
import { Toaster } from "@/components/ui/sonner";
import { CurrentDateTime } from "@/components/shell/CurrentDateTime";
import { signOut } from "@/lib/auth/authSession";
import { OWNER_ROUTES } from "@/lib/routes/ownerRoutes";
import { OwnerAccountMenu } from "./OwnerAccountMenu";

const NAV_ITEMS = [
  {
    href: OWNER_ROUTES.dashboard,
    label: "Tổng quan kinh doanh",
    icon: ChartColumn,
  },
  { href: OWNER_ROUTES.finance, label: "Tài chính", icon: Wallet },
  { href: OWNER_ROUTES.accounts, label: "Tài khoản Admin", icon: ShieldCheck },
  {
    href: OWNER_ROUTES.shiftUnavailabilityRequests,
    label: "Yêu cầu báo nghỉ",
    icon: CalendarClock,
  },
  { href: OWNER_ROUTES.refunds, label: "Chờ hoàn tiền", icon: HandCoins },
  {
    href: OWNER_ROUTES.unpaidItems,
    label: "Khoản chưa thanh toán",
    icon: Receipt,
  },
  { href: OWNER_ROUTES.reports, label: "Báo cáo", icon: BarChart3 },
  {
    href: OWNER_ROUTES.activityLogs,
    label: "Nhật ký hoạt động",
    icon: ScrollText,
  },
  { href: OWNER_ROUTES.notifications, label: "Thông báo", icon: Bell },
];

export function OwnerShell({
  children,
  notificationSlot,
}: {
  children: ReactNode;
  notificationSlot?: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const current = NAV_ITEMS.find((item) => pathname.startsWith(item.href));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  return (
    <SidebarProvider>
      <Sidebar collapsible="icon">
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                size="lg"
                render={<Link href={OWNER_ROUTES.dashboard} />}
                tooltip="OTCMS Chủ phòng khám"
              >
                <OtcmsBrandMark className="size-8" />
                <span className="grid flex-1 text-left leading-tight">
                  <span className="font-semibold">OTCMS</span>
                  <span className="text-xs text-muted-foreground">
                    Chủ phòng khám
                  </span>
                </span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>
        <SidebarContent>
          <SidebarMenu className="p-2">
            {NAV_ITEMS.map(({ href, label, icon: Icon }) => (
              <SidebarMenuItem key={href}>
                <SidebarMenuButton
                  isActive={current?.href === href}
                  render={<Link href={href} />}
                  tooltip={label}
                >
                  <Icon />
                  <span>{label}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarContent>
        <SidebarFooter>
          {error && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}
          <OwnerAccountMenu
            pending={pending}
            onExit={async () => {
              setPending(true);
              setError("");
              try {
                await signOut();
                router.replace("/staff-login");
              } catch {
                setError("Không thể đăng xuất. Hãy thử lại.");
                setPending(false);
              }
            }}
          />
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>
      <SidebarInset>
        <header className="flex h-14 shrink-0 items-center gap-3 border-b px-4">
          <SidebarTrigger />
          <span className="text-sm font-medium">
            Chủ phòng khám
            {current
              ? ` / ${current.label}`
              : pathname.startsWith(OWNER_ROUTES.account)
                ? " / Tài khoản của tôi"
                : ""}
          </span>
          <div className="ml-auto hidden md:block">
            <CurrentDateTime />
          </div>
          {notificationSlot}
        </header>
        <div className="min-w-0 flex-1 p-4 md:p-6">{children}</div>
      </SidebarInset>
      <Toaster position="bottom-right" />
    </SidebarProvider>
  );
}
