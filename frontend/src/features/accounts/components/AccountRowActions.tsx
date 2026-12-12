"use client";

import { Power, PowerOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { accountIdentifier } from "../accountDisplay";
import type { StatusTarget } from "../hooks/useAccountStatusChange";
import { accountScopeOf, type AccountListItem } from "../types/account";

type AccountRowActionsProps = {
  account: AccountListItem;
  onView: (id: string) => void;
  onStatusRequest: (target: StatusTarget) => void;
};

/** Nút Xem + nút Kích hoạt / Vô hiệu hóa hiển thị trực tiếp trên dòng. */
export function AccountRowActions({
  account,
  onView,
  onStatusRequest,
}: AccountRowActionsProps) {
  const identifier = accountIdentifier(account);
  const label = account.fullName ?? identifier;
  const scope = accountScopeOf(account.accountType);
  const canActivate = account.allowedActions.includes("activate");
  const canDeactivate = account.allowedActions.includes("deactivate");

  return (
    <div className="flex items-center justify-end gap-1">
      <Button
        variant="ghost"
        size="sm"
        aria-label={`Xem tài khoản ${identifier}`}
        onClick={() => onView(account.id)}
      >
        Xem
      </Button>
      {canActivate ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={() =>
            onStatusRequest({
              id: account.id,
              label,
              action: "activate",
              scope,
            })
          }
        >
          <Power aria-hidden="true" />
          Kích hoạt
        </Button>
      ) : null}
      {canDeactivate ? (
        <Button
          variant="ghost"
          size="sm"
          className="text-destructive hover:text-destructive"
          onClick={() =>
            onStatusRequest({
              id: account.id,
              label,
              action: "deactivate",
              scope,
            })
          }
        >
          <PowerOff aria-hidden="true" />
          Vô hiệu hóa
        </Button>
      ) : null}
    </div>
  );
}
