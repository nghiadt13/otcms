"use client";

import { KeyRound, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { DetailList } from "@/components/admin/DetailList";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { PageHeader } from "@/components/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ROLE_LABELS } from "@/lib/domain/clinicRoles";
import { cn } from "@/lib/utils";
import { useMyAccount } from "../hooks/useMyAccount";
import { AvatarEditor } from "./AvatarEditor";
import { ChangePasswordDialog } from "./ChangePasswordDialog";
import { ReceptionProfile } from "./ReceptionProfile";

const STATUS_VIEW = {
  ACTIVE: { tone: "success", label: "Đang hoạt động" },
  INACTIVE: { tone: "neutral", label: "Đã vô hiệu hóa" },
} as const;

/** Trang tài khoản cá nhân: tổng quan hồ sơ, ảnh đại diện, thông tin công việc và tài khoản. */
export function MyAccountProfile({
  title = "Hồ sơ tài khoản",
  variant = "default",
}: {
  title?: string;
  variant?: "default" | "doctor";
} = {}) {
  const doctorView = variant === "doctor";
  const { account, loading, error, reload } = useMyAccount();
  const [passwordOpen, setPasswordOpen] = useState(false);

  const canChangePassword = account?.allowedActions.includes("changePassword");
  const isReceptionist =
    account?.kind === "STAFF" && account.role === "RECEPTIONIST";
  const staffLayout = doctorView
    ? "grid min-w-0 gap-4 @3xl:grid-cols-2"
    : isReceptionist
      ? "grid gap-6"
      : "grid gap-6 md:grid-cols-2 md:items-start";
  const passwordAction = canChangePassword ? (
    <Button
      variant="outline"
      className={doctorView ? "h-10 text-primary" : undefined}
      onClick={() => setPasswordOpen(true)}
    >
      <KeyRound
        className={cn("size-4", !doctorView && "mr-2")}
        aria-hidden="true"
      />
      Đổi mật khẩu
    </Button>
  ) : null;

  return (
    <div className={cn("max-w-5xl", doctorView && "@container min-w-0")}>
      <PageHeader
        title={title}
        description={
          isReceptionist
            ? "Thông tin công việc, tài khoản và ảnh đại diện của bạn."
            : "Tên hiển thị, vai trò và ảnh đại diện của bạn."
        }
        actions={
          doctorView && account?.kind === "STAFF" ? undefined : passwordAction
        }
      />

      {error ? (
        <div
          role="alert"
          className={cn(
            "mb-4 text-sm text-destructive",
            doctorView && "rounded-xl border border-destructive/30 bg-card p-4",
          )}
        >
          <p>{error}</p>
          <Button variant="outline" size="sm" className="mt-2" onClick={reload}>
            Thử lại
          </Button>
        </div>
      ) : null}

      {account ? (
        <div className="grid gap-6">
          {account.kind === "STAFF" ? (
            <div className={staffLayout}>
              <section
                aria-label="Tổng quan hồ sơ"
                className={cn(
                  "space-y-5 rounded-xl border bg-card",
                  doctorView
                    ? "min-w-0 p-4 wrap-anywhere @3xl:p-5"
                    : "p-5 sm:p-6",
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className={cn("space-y-1", doctorView && "min-w-0")}>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2
                        className={cn(
                          "text-xl font-semibold tracking-tight",
                          doctorView && "basis-full",
                        )}
                      >
                        {account.displayName}
                      </h2>
                      <Badge variant="secondary">
                        {ROLE_LABELS[account.role]}
                      </Badge>
                      <StatusBadge tone={STATUS_VIEW[account.status].tone}>
                        {STATUS_VIEW[account.status].label}
                      </StatusBadge>
                    </div>
                    {account.username && !doctorView ? (
                      <p className="text-sm text-muted-foreground">
                        Tên đăng nhập:{" "}
                        <span className="font-medium text-foreground">
                          {account.username}
                        </span>
                      </p>
                    ) : null}
                  </div>
                </div>
                <div className="border-t pt-5">
                  <AvatarEditor
                    account={account}
                    headingLevel="h3"
                    inline={doctorView}
                  />
                </div>
              </section>

              <div
                className={
                  isReceptionist ? "grid gap-6 md:grid-cols-2" : "grid gap-6"
                }
              >
                {isReceptionist ? <ReceptionProfile /> : null}
                <section
                  aria-labelledby="account-summary-heading"
                  className={cn(
                    "flex flex-col rounded-xl border bg-card",
                    doctorView
                      ? "min-w-0 p-4 wrap-anywhere @3xl:p-5"
                      : "p-5 sm:p-6",
                  )}
                >
                  <div className="flex items-start gap-2.5">
                    <ShieldCheck
                      className="mt-0.5 size-5 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                    <div>
                      <h2
                        id="account-summary-heading"
                        className="text-lg font-semibold"
                      >
                        Thông tin tài khoản
                      </h2>
                      <p className="mt-0.5 text-sm text-muted-foreground">
                        Thông tin đăng nhập và quyền hạn trên hệ thống.
                      </p>
                    </div>
                  </div>
                  <div className="mt-5 flex-1">
                    <DetailList
                      items={[
                        { label: "Tên hiển thị", value: account.displayName },
                        { label: "Tên đăng nhập", value: account.username },
                        { label: "Vai trò", value: ROLE_LABELS[account.role] },
                        {
                          label: "Trạng thái",
                          value: (
                            <StatusBadge
                              tone={STATUS_VIEW[account.status].tone}
                            >
                              {STATUS_VIEW[account.status].label}
                            </StatusBadge>
                          ),
                        },
                      ]}
                    />
                  </div>
                  {doctorView && passwordAction ? (
                    <div className="mt-5 border-t pt-4">{passwordAction}</div>
                  ) : null}
                </section>
              </div>
            </div>
          ) : (
            <section className="rounded-xl border bg-card p-5 sm:p-6">
              <AvatarEditor account={account} />
            </section>
          )}
        </div>
      ) : loading ? (
        <div className={doctorView ? staffLayout : "grid gap-6"} aria-hidden>
          {doctorView ? (
            <>
              <Skeleton className="h-48 w-full rounded-xl" />
              <Skeleton className="h-48 w-full rounded-xl" />
            </>
          ) : (
            <>
              <Skeleton className="h-44 w-full rounded-xl" />
              <div className="grid gap-6 md:grid-cols-2">
                <Skeleton className="h-36 w-full rounded-xl" />
                <Skeleton className="h-36 w-full rounded-xl" />
              </div>
            </>
          )}
        </div>
      ) : null}

      <ChangePasswordDialog
        open={passwordOpen}
        onOpenChange={setPasswordOpen}
      />
    </div>
  );
}
