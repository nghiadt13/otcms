"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronsUpDown, LogOut, UserRound } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ACCOUNT_AVATAR_CHANGED_EVENT,
  loadAccountAvatarUrl,
} from "@/lib/auth/accountAvatarCache";
import {
  fetchCurrentAccount,
  type CurrentAccount,
} from "@/lib/auth/currentAccountApi";
import { OWNER_ROUTES } from "@/lib/routes/ownerRoutes";

function AccountSummary({ account }: { account: CurrentAccount | null }) {
  const name = account?.displayName || account?.username;
  return (
    <>
      <Avatar className="size-8 rounded-lg">
        {account?.avatarUrl ? (
          <AvatarImage src={account.avatarUrl} alt={name ?? "Tài khoản"} />
        ) : null}
        <AvatarFallback className="rounded-lg">
          {(name ?? "").slice(0, 2).toUpperCase()}
        </AvatarFallback>
      </Avatar>
      <span className="grid flex-1 text-left leading-tight">
        {name ? (
          <>
            <span className="truncate text-sm font-medium">{name}</span>
            <span className="truncate text-xs text-muted-foreground">
              Chủ phòng khám
            </span>
          </>
        ) : (
          <>
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="mt-1 h-3 w-20" />
          </>
        )}
      </span>
    </>
  );
}

export function OwnerAccountMenu({
  pending,
  onExit,
}: {
  pending: boolean;
  onExit: () => void;
}) {
  const { isMobile, setOpenMobile } = useSidebar();
  const [account, setAccount] = useState<CurrentAccount | null>(null);

  useEffect(() => {
    let active = true;
    const load = () => {
      fetchCurrentAccount()
        .then(async (current) => {
          const avatarUrl = current?.avatarUrl
            ? await loadAccountAvatarUrl(current.id)
            : null;
          if (active) setAccount(current ? { ...current, avatarUrl } : null);
        })
        .catch(() => {
          if (active) setAccount(null);
        });
    };
    load();
    window.addEventListener(ACCOUNT_AVATAR_CHANGED_EVENT, load);
    return () => {
      active = false;
      window.removeEventListener(ACCOUNT_AVATAR_CHANGED_EVENT, load);
    };
  }, []);

  const accountName = account?.displayName || account?.username || "Tài khoản";
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<SidebarMenuButton size="lg" tooltip={accountName} />}
          >
            <AccountSummary account={account} />
            <ChevronsUpDown className="ml-auto size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-64"
            side={isMobile ? "bottom" : "right"}
            align="end"
            sideOffset={8}
          >
            <div className="flex items-center gap-2 px-1.5 py-1.5">
              <AccountSummary account={account} />
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              render={<Link href={OWNER_ROUTES.account} />}
              onClick={() => setOpenMobile(false)}
            >
              <UserRound /> Tài khoản của tôi
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              disabled={pending}
              onClick={onExit}
            >
              <LogOut /> {pending ? "Đang đăng xuất…" : "Đăng xuất"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
