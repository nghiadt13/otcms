"use client";

import { OtcmsBrandMark } from "@/components/brand/OtcmsBrandMark";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, CalendarClock, ChevronRight, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { signOut } from "@/lib/auth/authSession";
import { apiRequest } from "@/lib/api/client";
import { CurrentDateTime } from "@/components/shell/CurrentDateTime";
import {
  SidebarNavGroup,
  type SidebarNavGroupData,
} from "@/components/shell/SidebarNavGroup";
import { UnreadCountBadge } from "@/components/shell/UnreadCountBadge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { Toaster } from "@/components/ui/sonner";
import { ConfirmActionDialog } from "@/components/admin/ConfirmActionDialog";
import { cn } from "@/lib/utils";
import { receptionHref, receptionNavigation } from "../navigation";
import { getReceptionCounterClaimsState } from "../api/receptionLiveApi";
import { ReceptionAccountMenu } from "./ReceptionAccountMenu";
import { ReceptionProvider } from "./ReceptionProvider";

const PERSONAL_RECEPTION_PATHS = new Set<string>([
  receptionHref("shift-requests"),
  receptionHref("notifications"),
  receptionHref("account"),
]);

// Nhóm menu theo `group` của navigation.ts, cùng dạng sidebar khu admin (SidebarNavGroup).
const navGroups: SidebarNavGroupData[] = [
  ...new Set(receptionNavigation.map((item) => item.group)),
].map((label) => ({
  label,
  items: receptionNavigation
    .filter((item) => item.group === label)
    .map((item) => ({
      title: item.title,
      href: receptionHref(item.section),
      icon: item.icon,
    })),
}));

function Menu({ onExit }: { onExit: () => void }) {
  const path = usePathname();
  const { setOpenMobile } = useSidebar();
  // Trạng thái do người dùng tự bấm; chưa bấm thì mọi nhóm mặc định mở (như admin).
  const [userOpen, setUserOpen] = useState<Record<string, boolean>>({});
  return (
    <Sidebar collapsible="icon" className="reception-no-print">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              render={<Link href="/reception" />}
              tooltip="OTCMS Lễ tân"
            >
              <OtcmsBrandMark className="size-8" />
              <span className="grid flex-1 text-left leading-tight">
                <span className="truncate font-semibold">OTCMS</span>
                <span className="truncate text-xs text-muted-foreground">
                  Khu vực lễ tân
                </span>
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        {navGroups.map((group) => (
          <SidebarNavGroup
            key={group.label}
            group={group}
            activeHref={path}
            open={userOpen[group.label] ?? true}
            onOpenChange={(open) =>
              setUserOpen((current) => ({ ...current, [group.label]: open }))
            }
            onNavigate={() => setOpenMobile(false)}
          />
        ))}
      </SidebarContent>
      <SidebarFooter>
        <ReceptionAccountMenu onExit={onExit} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
function Frame({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const isPersonalRoute = PERSONAL_RECEPTION_PATHS.has(path);
  const [unread, setUnread] = useState(0);
  const [notificationRevision, setNotificationRevision] = useState(0);
  const [shiftStatus, setShiftStatus] = useState<
    "loading" | "active" | "inactive" | "error"
  >(isPersonalRoute ? "active" : "loading");
  const [shiftRevision, setShiftRevision] = useState(0);
  const [exitOpen, setExitOpen] = useState(false);
  const item = receptionNavigation.find(
    (item) => receptionHref(item.section) === path,
  );
  const retryShiftCheck = useCallback(() => {
    setShiftStatus("loading");
    setShiftRevision((revision) => revision + 1);
  }, []);
  useEffect(() => {
    if (isPersonalRoute) return;
    const controller = new AbortController();
    getReceptionCounterClaimsState(controller.signal)
      .then((state) => {
        if (controller.signal.aborted) return;
        setShiftStatus(state.onActiveShift === false ? "inactive" : "active");
      })
      .catch(() => {
        if (!controller.signal.aborted) setShiftStatus("error");
      });
    return () => controller.abort();
  }, [isPersonalRoute, path, shiftRevision]);
  useEffect(() => {
    const changed = () => setNotificationRevision((revision) => revision + 1);
    window.addEventListener("notifications:changed", changed);
    return () => window.removeEventListener("notifications:changed", changed);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    apiRequest<{ unreadCount: number }>(
      "/api/v1/me/notifications/unread-count",
      {
        signal: controller.signal,
      },
    )
      .then((result) => {
        if (!controller.signal.aborted) setUnread(result.unreadCount);
      })
      .catch(() => {
        // Keep the last count if the notification service is temporarily unavailable.
      });
    return () => controller.abort();
  }, [path, notificationRevision]);
  return (
    <SidebarProvider>
      <Menu onExit={() => setExitOpen(true)} />
      <SidebarInset className="min-w-0">
        <header className="reception-no-print flex h-14 shrink-0 items-center gap-2 border-b px-4">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="mr-2 h-4" />
          <nav aria-label="Breadcrumb" className="flex min-w-0 items-center">
            <ol className="flex min-w-0 items-center gap-1.5 text-xs sm:text-sm">
              {item && (
                <>
                  <li className="hidden items-center text-muted-foreground sm:inline-flex">
                    {item.group}
                  </li>
                  <li
                    className="hidden items-center text-muted-foreground sm:inline-flex"
                    aria-hidden="true"
                  >
                    <ChevronRight className="size-3.5" />
                  </li>
                </>
              )}
              <li
                className="truncate font-medium text-foreground"
                aria-current="page"
              >
                {item?.title ?? "Lễ tân"}
              </li>
            </ol>
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <CurrentDateTime />
            <Separator orientation="vertical" className="h-4" />
            <Link
              href={receptionHref("notifications")}
              className={cn(
                buttonVariants({ variant: "ghost", size: "icon" }),
                "relative",
              )}
              aria-label={
                unread > 0 ? `Thông báo, ${unread} chưa đọc` : "Thông báo"
              }
            >
              <Bell aria-hidden />
              <UnreadCountBadge count={unread} />
            </Link>
          </div>
        </header>
        <main id="reception-main" className="min-w-0 flex-1 p-4 text-sm md:p-6">
          {isPersonalRoute ? (
            children
          ) : shiftStatus === "loading" ? (
            <div
              className="space-y-4"
              role="status"
              aria-label="Đang kiểm tra ca trực"
            >
              <Skeleton className="h-8 w-64" />
              <Skeleton className="h-48 w-full" />
            </div>
          ) : shiftStatus === "inactive" ? (
            <ReceptionOffShiftNotice onRetry={retryShiftCheck} />
          ) : shiftStatus === "error" ? (
            <section className="mx-auto max-w-lg space-y-3 rounded-xl border bg-card p-6 text-center">
              <p role="alert" className="text-muted-foreground">
                Không thể kiểm tra trạng thái ca trực hiện tại.
              </p>
              <Button variant="outline" onClick={retryShiftCheck}>
                <RefreshCw className="mr-2 size-4" aria-hidden="true" />
                Thử lại
              </Button>
            </section>
          ) : (
            children
          )}
        </main>
      </SidebarInset>
      <Toaster position="bottom-right" />
      <ConfirmActionDialog
        open={exitOpen}
        onOpenChange={setExitOpen}
        title="Đăng xuất khỏi OTCMS?"
        description="Bạn sẽ quay về màn hình đăng nhập nhân viên."
        confirmLabel="Đăng xuất"
        pendingLabel="Đang đăng xuất..."
        onConfirm={async () => {
          await signOut();
          router.replace("/staff-login");
        }}
      />
    </SidebarProvider>
  );
}
function ReceptionOffShiftNotice({ onRetry }: { onRetry: () => void }) {
  return (
    <section
      aria-label="Chưa trong ca trực"
      className="mx-auto max-w-xl space-y-4 rounded-xl border bg-card p-6"
    >
      <div className="flex items-center gap-2 text-foreground">
        <CalendarClock className="size-5 text-primary" aria-hidden="true" />
        <h1 className="text-lg font-semibold">
          Bạn chưa có ca trực đang hoạt động
        </h1>
      </div>
      <p className="text-muted-foreground">
        Dữ liệu bệnh nhân, lịch hẹn, thu phí và điều phối hàng đợi chỉ hiển thị
        trong khung giờ ca trực được quản trị viên phân công.
      </p>
      <div className="flex flex-wrap gap-2 pt-1">
        <Link
          href={receptionHref("shift-requests")}
          className={buttonVariants({ variant: "default" })}
        >
          Báo nghỉ / báo bận
        </Link>
        <Link
          href={receptionHref("account")}
          className={buttonVariants({ variant: "outline" })}
        >
          Tài khoản của tôi
        </Link>
        <Button variant="ghost" onClick={onRetry}>
          <RefreshCw className="mr-2 size-4" aria-hidden="true" />
          Kiểm tra lại
        </Button>
      </div>
    </section>
  );
}

export function ReceptionShell({ children }: { children: ReactNode }) {
  return (
    <ReceptionProvider>
      <Frame>{children}</Frame>
    </ReceptionProvider>
  );
}
