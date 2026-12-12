"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ChevronsUpDown, KeyRound, LogOut, UserRound } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { ROLE_LABELS } from "@/lib/domain/clinicRoles";
import { DOCTOR_ROUTES } from "@/lib/routes/doctorRoutes";
import { signOut as endSession } from "@/lib/auth/authSession";
import { cn } from "@/lib/utils";
import { ChangePasswordDialog } from "@/features/my-account/components/ChangePasswordDialog";
import { useMyAccount } from "@/features/my-account/hooks/useMyAccount";
import type { MyAccount } from "@/features/my-account/types/myAccount";

const menuItemClass =
  "min-h-11 cursor-pointer gap-3 rounded-lg px-3 py-2 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring [&_svg:not([class*='size-'])]:size-4.5 [&>svg]:[stroke-width:1.75]";
const standardItemClass = cn(
  menuItemClass,
  "hover:bg-primary/10 focus:bg-primary/10 data-highlighted:bg-primary/10 [&_svg]:text-primary",
);

// Nhân viên hiện tên đăng nhập và vai trò; tài khoản bệnh nhân (chỉ khi phiên giả là
// bệnh nhân) hiện tên hiển thị và nhãn "Bệnh nhân".
function accountLabels(account: MyAccount): { name: string; role: string } {
  return account.kind === "STAFF"
    ? {
        name: account.displayName || account.username,
        role: ROLE_LABELS[account.role],
      }
    : { name: account.displayName, role: ROLE_LABELS.PATIENT };
}

function AccountSummary({ account }: { account: MyAccount | null }) {
  const labels = account ? accountLabels(account) : null;
  return (
    <>
      <Avatar className="size-8 shrink-0 rounded-lg after:rounded-lg">
        {account?.avatarUrl ? (
          <AvatarImage src={account.avatarUrl} alt="" className="rounded-lg" />
        ) : null}
        <AvatarFallback className="rounded-lg bg-primary/10 font-semibold text-primary">
          {labels ? labels.name.slice(0, 2).toUpperCase() : ""}
        </AvatarFallback>
      </Avatar>
      <span className="grid min-w-0 flex-1 gap-0.5 text-left leading-tight group-data-[collapsible=icon]:hidden">
        {labels ? (
          <>
            <span className="truncate text-sm font-semibold">
              {labels.name}
            </span>
            <span className="truncate text-xs text-muted-foreground">
              {labels.role}
            </span>
          </>
        ) : (
          <>
            <Skeleton className="h-3.5 w-24 max-w-full" />
            <Skeleton className="mt-1 h-3 w-16 max-w-full" />
          </>
        )}
      </span>
    </>
  );
}

export function DoctorAccountMenu() {
  const router = useRouter();
  const { isMobile } = useSidebar();
  const { account } = useMyAccount();
  const accountName = account ? accountLabels(account).name : "";
  // Dialog nằm ngoài DropdownMenuContent: để trong menu thì bị unmount khi menu đóng.
  const [passwordOpen, setPasswordOpen] = useState(false);

  async function signOut() {
    // endSession bỏ qua lỗi mạng và luôn xoá phiên phía trình duyệt.
    await endSession();
    // replace: nút Back không đưa người dùng quay lại khu bác sĩ.
    router.replace("/staff-login");
  }

  return (
    <>
      <SidebarMenu>
        <SidebarMenuItem>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <SidebarMenuButton
                  size="lg"
                  aria-label={
                    accountName
                      ? `Menu tài khoản ${accountName}`
                      : "Menu tài khoản"
                  }
                  tooltip={accountName || "Tài khoản"}
                  className="gap-3 rounded-xl border border-sidebar-border bg-sidebar px-2.5 hover:bg-primary/10 hover:text-sidebar-foreground aria-expanded:bg-primary/10 aria-expanded:text-sidebar-foreground focus-visible:ring-primary motion-reduce:transition-none group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:border-0 [&>svg]:size-4.5"
                />
              }
            >
              <AccountSummary account={account} />
              <ChevronsUpDown
                aria-hidden
                className="ml-auto size-4.5 shrink-0 text-primary group-data-[collapsible=icon]:hidden"
                strokeWidth={1.75}
              />
            </DropdownMenuTrigger>
            <DropdownMenuContent
              className="w-64 min-w-0 max-w-[min(calc(100vw-1rem),var(--available-width))] rounded-xl p-1.5 motion-reduce:animate-none!"
              side={isMobile ? "top" : "right"}
              align="end"
              sideOffset={6}
            >
              <div className="mb-1 flex min-w-0 items-center gap-3 rounded-lg bg-primary/5 px-3 py-2.5">
                <AccountSummary account={account} />
              </div>
              <DropdownMenuItem
                className={standardItemClass}
                render={<Link href={DOCTOR_ROUTES.account} />}
              >
                <UserRound aria-hidden /> Hồ sơ tài khoản
              </DropdownMenuItem>
              <DropdownMenuItem
                className={standardItemClass}
                onClick={() => setPasswordOpen(true)}
              >
                <KeyRound aria-hidden /> Đổi mật khẩu
              </DropdownMenuItem>
              <DropdownMenuSeparator className="mx-1" />
              <DropdownMenuItem
                variant="destructive"
                className={cn(
                  menuItemClass,
                  "hover:bg-destructive/10 data-highlighted:bg-destructive/10",
                )}
                onClick={signOut}
              >
                <LogOut aria-hidden /> Đăng xuất
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarMenuItem>
      </SidebarMenu>
      <ChangePasswordDialog
        open={passwordOpen}
        onOpenChange={setPasswordOpen}
      />
    </>
  );
}
