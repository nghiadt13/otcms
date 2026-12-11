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
import { useMyAccount } from "../hooks/useMyAccount";
import { AvatarEditor } from "./AvatarEditor";
import { ChangePasswordDialog } from "./ChangePasswordDialog";
import { ReceptionProfile } from "./ReceptionProfile";

const STATUS_VIEW = {
  ACTIVE: { tone: "success", label: "Đang hoạt động" },
  INACTIVE: { tone: "neutral", label: "Đã vô hiệu hóa" },
} as const;

/** Trang tài khoản cá nhân: tổng quan hồ sơ, ảnh đại diện, thông tin công việc và tài khoản. */
export function MyAccountProfile() {
  const { account, loading, error, reload } = useMyAccount();
  const [passwordOpen, setPasswordOpen] = useState(false);

  const canChangePassword = account?.allowedActions.includes("changePassword");
  const isReceptionist =
    account?.kind === "STAFF" && account.role === "RECEPTIONIST";

  return (
    <div className="max-w-5xl">
      <PageHeader
        title="Hồ sơ tài khoản"
        description={
          isReceptionist
            ? "Thông tin công việc, tài khoản và ảnh đại diện của bạn."
            : "Tên hiển thị, vai trò và ảnh đại diện của bạn."
        }
        actions={
          canChangePassword ? (
            <Button variant="outline" onClick={() => setPasswordOpen(true)}>
              <KeyRound className="mr-2 size-4" aria-hidden="true" />
              Đổi mật khẩu
            </Button>
          ) : null
        }
      />

      {error ? (
        <div role="alert" className="mb-4 text-sm text-destructive">
          <p>{error}</p>
          <Button variant="outline" size="sm" className="mt-2" onClick={reload}>
            Thử lại
          </Button>
        </div>
      ) : null}

      {account ? (
        <div className="grid gap-6">
          {account.kind === "STAFF" ? (
            <div
              className={
                isReceptionist
                  ? "grid gap-6"
                  : "grid gap-6 md:grid-cols-2 md:items-start"
              }
            >
              <section
                aria-label="Tổng quan hồ sơ"
                className="space-y-5 rounded-xl border bg-card p-5 sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-xl font-semibold tracking-tight">
                        {account.displayName}
                      </h2>
                      <Badge variant="secondary">
                        {ROLE_LABELS[account.role]}
                      </Badge>
                      <StatusBadge tone={STATUS_VIEW[account.status].tone}>
                        {STATUS_VIEW[account.status].label}
                      </StatusBadge>
                    </div>
                    {account.username ? (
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
                  <AvatarEditor account={account} headingLevel="h3" />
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
                  className="flex flex-col rounded-xl border bg-card p-5 sm:p-6"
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
        <div className="grid gap-6" aria-hidden>
          <Skeleton className="h-44 w-full rounded-xl" />
          <div className="grid gap-6 md:grid-cols-2">
            <Skeleton className="h-36 w-full rounded-xl" />
            <Skeleton className="h-36 w-full rounded-xl" />
          </div>
        </div>
      ) : null}

      <ChangePasswordDialog
        open={passwordOpen}
        onOpenChange={setPasswordOpen}
      />
    </div>
  );
}
