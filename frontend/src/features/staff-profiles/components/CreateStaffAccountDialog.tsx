"use client";

import { useState } from "react";
import { FieldError } from "@/components/admin/FieldError";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  ROLE_LABELS,
  STAFF_ROLES,
  type StaffRole,
} from "@/lib/domain/clinicRoles";
import { messageFromError } from "@/lib/messages/appMessages";
import {
  PASSWORD_HINT,
  USERNAME_HINT,
  validateStaffAccountPassword,
  validateStaffAccountUsername,
} from "../schema/staffAccountFieldRules";
import {
  createStaffAccount,
  type IssuedStaffAccount,
} from "../api/staffAccountApi";

export function CreateStaffAccountDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<StaffRole>("RECEPTIONIST");
  const [issued, setIssued] = useState<IssuedStaffAccount | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    username?: string;
    password?: string;
  }>({});
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    // Cùng quy tắc với form tạo tài khoản ở màn Tài khoản (cùng endpoint).
    const local = {
      username: validateStaffAccountUsername(username) ?? undefined,
      password: validateStaffAccountPassword(password) ?? undefined,
    };
    setFieldErrors(local);
    if (local.username || local.password) return;
    setPending(true);
    setError(null);
    try {
      setIssued(
        await createStaffAccount({
          username: username.trim(),
          initialPassword: password,
          role,
        }),
      );
    } catch (cause) {
      setError(messageFromError(cause));
    } finally {
      setPending(false);
    }
  }

  function close() {
    setIssued(null);
    setUsername("");
    setPassword("");
    setError(null);
    setFieldErrors({});
    onOpenChange(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !pending) close();
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Cấp tài khoản nhân viên</DialogTitle>
          <DialogDescription>
            Nhân viên dùng tên đăng nhập và mật khẩu khởi tạo để đăng nhập. Sau
            đó tạo hồ sơ nhân viên.
          </DialogDescription>
        </DialogHeader>
        {issued ? (
          <div className="grid gap-2 text-sm">
            <p>Đã cấp tài khoản {ROLE_LABELS[issued.role]}.</p>
            <p>
              Tên đăng nhập: <strong>{issued.username}</strong>
            </p>
            <p>
              Mật khẩu tạm:{" "}
              <strong className="break-all select-all">
                {issued.temporaryPassword}
              </strong>
            </p>
            <p className="text-muted-foreground">
              Lưu mật khẩu ngay; hệ thống chỉ hiện một lần.
            </p>
            <DialogFooter>
              <Button type="button" onClick={close}>
                Đóng
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form
            className="grid gap-4"
            noValidate
            onSubmit={(event) => void submit(event)}
          >
            <div className="grid gap-1.5">
              <Label htmlFor="staff-account-name">Tên đăng nhập</Label>
              <Input
                id="staff-account-name"
                value={username}
                maxLength={30}
                required
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                aria-invalid={fieldErrors.username ? true : undefined}
                onChange={(event) => {
                  setUsername(event.target.value);
                  setFieldErrors((current) => ({
                    ...current,
                    username: undefined,
                  }));
                }}
              />
              <p className="text-xs text-muted-foreground">{USERNAME_HINT}</p>
              <FieldError message={fieldErrors.username} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="staff-account-password">Mật khẩu khởi tạo</Label>
              <Input
                id="staff-account-password"
                type="password"
                autoComplete="new-password"
                value={password}
                required
                aria-invalid={fieldErrors.password ? true : undefined}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setFieldErrors((current) => ({
                    ...current,
                    password: undefined,
                  }));
                }}
              />
              <p className="text-xs text-muted-foreground">{PASSWORD_HINT}</p>
              <FieldError message={fieldErrors.password} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="staff-account-role">Vai trò</Label>
              <NativeSelect
                id="staff-account-role"
                value={role}
                onChange={(event) => setRole(event.target.value as StaffRole)}
              >
                {STAFF_ROLES.map((item) => (
                  <NativeSelectOption key={item} value={item}>
                    {ROLE_LABELS[item]}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={close}>
                Hủy
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? "Đang cấp..." : "Cấp tài khoản"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
