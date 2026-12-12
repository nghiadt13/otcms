"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Briefcase,
  ImagePlus,
  KeyRound,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { DetailList } from "@/components/admin/DetailList";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { PageHeader } from "@/components/PageHeader";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { apiRequest } from "@/lib/api/client";
import {
  ACCOUNT_AVATAR_CHANGED_EVENT,
  loadAccountAvatarUrl,
  notifyAccountAvatarChanged,
} from "@/lib/auth/accountAvatarCache";
import {
  fetchCurrentAccount,
  resetCurrentAccountCache,
  type CurrentAccount,
} from "@/lib/auth/currentAccountApi";
import { messageFromError } from "@/lib/messages/appMessages";
import { hasAvatarImageSignature } from "../schema/avatarImageRules";

type StaffProfile = { displayName: string; workContact: string | null };

export function ProfileScreen({ edit = false }: { edit?: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const previewUrlRef = useRef<string | null>(null);
  const [account, setAccount] = useState<CurrentAccount | null>(null);
  const [staffProfile, setStaffProfile] = useState<StaffProfile | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const current = await fetchCurrentAccount();
        if (!current) {
          if (active) setError("Không tìm thấy tài khoản đang đăng nhập.");
          return;
        }
        const [image, staff] = await Promise.all([
          current.avatarUrl
            ? loadAccountAvatarUrl(current.id)
            : Promise.resolve(null),
          apiRequest<{ profile: StaffProfile | null }>(
            "/api/v1/me/staff-profile",
          ).catch(() => ({ profile: null })),
        ]);
        if (active) {
          setAccount(current);
          setAvatarUrl(image);
          setStaffProfile(staff.profile);
        }
      } catch (cause) {
        if (active) setError(messageFromError(cause));
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    window.addEventListener(ACCOUNT_AVATAR_CHANGED_EVENT, load);
    return () => {
      active = false;
      window.removeEventListener(ACCOUNT_AVATAR_CHANGED_EVENT, load);
    };
  }, []);

  useEffect(
    () => () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    },
    [],
  );

  async function chooseFile(selected: File | null) {
    if (!selected) return;
    const typeAndSizeOk =
      ["image/png", "image/jpeg", "image/webp"].includes(selected.type) &&
      selected.size <= 2 * 1024 * 1024;
    if (!typeAndSizeOk || !(await hasAvatarImageSignature(selected))) {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
      setPreviewUrl(null);
      setFile(null);
      if (input.current) input.current.value = "";
      setError(
        typeAndSizeOk
          ? "Tệp không phải ảnh JPG, PNG hoặc WebP hợp lệ."
          : "Chọn ảnh JPG, PNG hoặc WebP, tối đa 2 MB.",
      );
      return;
    }
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    const url = URL.createObjectURL(selected);
    previewUrlRef.current = url;
    setPreviewUrl(url);
    setFile(selected);
    setError("");
  }

  function cancelPending() {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = null;
    setPreviewUrl(null);
    setFile(null);
    if (input.current) input.current.value = "";
    setError("");
    if (edit) router.push("/imaging/profile");
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!file) {
      if (edit) router.push("/imaging/profile");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const form = new FormData();
      form.append("photo", file);
      await apiRequest("/api/v1/me/avatar", { method: "PUT", body: form });
      resetCurrentAccountCache();
      notifyAccountAvatarChanged();
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
      setPreviewUrl(null);
      setFile(null);
      if (edit) router.push("/imaging/profile");
    } catch (cause) {
      setError(messageFromError(cause));
    } finally {
      setSaving(false);
    }
  }

  async function removeAvatar() {
    setSaving(true);
    setError("");
    try {
      await apiRequest("/api/v1/me/avatar", { method: "DELETE" });
      resetCurrentAccountCache();
      notifyAccountAvatarChanged();
      setAvatarUrl(null);
      setFile(null);
    } catch (cause) {
      setError(messageFromError(cause));
    } finally {
      setSaving(false);
    }
  }

  const name = account?.displayName || account?.username || "Tài khoản";
  const shownAvatar = previewUrl ?? avatarUrl;
  const isActive = account?.status !== "INACTIVE";

  return (
    <div className="max-w-5xl">
      <PageHeader
        title={edit ? "Cập nhật ảnh đại diện" : "Tài khoản của tôi"}
        description="Thông tin công việc, tài khoản và ảnh đại diện của bạn."
        actions={
          !edit ? (
            <Button
              variant="outline"
              nativeButton={false}
              render={<Link href="/imaging/change-password" />}
            >
              <KeyRound className="mr-2 size-4" aria-hidden="true" />
              Đổi mật khẩu
            </Button>
          ) : null
        }
      />

      {error ? (
        <p role="alert" className="mb-4 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      {loading ? (
        <div className="grid gap-6" aria-hidden>
          <Skeleton className="h-44 w-full rounded-xl" />
          <div className="grid gap-6 md:grid-cols-2">
            <Skeleton className="h-36 w-full rounded-xl" />
            <Skeleton className="h-36 w-full rounded-xl" />
          </div>
        </div>
      ) : account ? (
        <div className="grid gap-6">
          <section
            aria-label="Tổng quan hồ sơ"
            className="space-y-5 rounded-xl border bg-card p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-semibold tracking-tight">
                    {name}
                  </h2>
                  <Badge variant="secondary">
                    Kỹ thuật viên chẩn đoán hình ảnh
                  </Badge>
                  {account.status ? (
                    <StatusBadge tone={isActive ? "success" : "neutral"}>
                      {isActive ? "Đang hoạt động" : "Đã khóa"}
                    </StatusBadge>
                  ) : null}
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

            <form
              onSubmit={(event) => void save(event)}
              className="space-y-3 border-t pt-5"
            >
              <h3 className="text-base font-medium">Ảnh đại diện</h3>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <Avatar className="size-16">
                  {shownAvatar ? (
                    <AvatarImage
                      src={shownAvatar}
                      alt={`Ảnh đại diện của ${name}`}
                    />
                  ) : null}
                  <AvatarFallback>
                    {name.slice(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="grid gap-2">
                  <Input
                    ref={input}
                    aria-label="Chọn ảnh đại diện"
                    className="sr-only"
                    tabIndex={-1}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(event) => {
                      void chooseFile(event.target.files?.[0] ?? null);
                    }}
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="outline"
                      type="button"
                      disabled={saving}
                      onClick={() => input.current?.click()}
                    >
                      <ImagePlus aria-hidden="true" />
                      Chọn ảnh
                    </Button>
                    {avatarUrl && !file ? (
                      <Button
                        variant="outline"
                        type="button"
                        disabled={saving}
                        className="text-destructive hover:text-destructive"
                        onClick={() => void removeAvatar()}
                      >
                        <Trash2 aria-hidden="true" />
                        Gỡ ảnh
                      </Button>
                    ) : null}
                    {file ? (
                      <>
                        <Button
                          variant="outline"
                          type="button"
                          disabled={saving}
                          onClick={cancelPending}
                        >
                          Hủy
                        </Button>
                        <Button type="submit" disabled={saving}>
                          {saving ? "Đang lưu..." : "Lưu ảnh"}
                        </Button>
                      </>
                    ) : null}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    JPEG, PNG hoặc WEBP, tối đa 2 MB.
                  </p>
                </div>
              </div>
            </form>
          </section>

          <div className="grid gap-6 md:grid-cols-2">
            <section
              aria-labelledby="imaging-work-profile-heading"
              className="flex flex-col rounded-xl border bg-card p-5 sm:p-6"
            >
              <div className="flex items-start gap-2.5">
                <Briefcase
                  className="mt-0.5 size-5 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <div>
                  <h2
                    id="imaging-work-profile-heading"
                    className="text-lg font-semibold"
                  >
                    Hồ sơ công việc
                  </h2>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    Thông tin do quản trị viên cập nhật.
                  </p>
                </div>
              </div>
              <div className="mt-5 flex-1">
                <DetailList
                  items={[
                    {
                      label: "Họ tên",
                      value:
                        staffProfile?.displayName ||
                        account.displayName ||
                        "Chưa cập nhật",
                    },
                    {
                      label: "Liên hệ công việc",
                      value:
                        staffProfile?.workContact?.trim() ||
                        account.email ||
                        "Chưa cập nhật",
                    },
                  ]}
                />
              </div>
            </section>

            <section
              aria-labelledby="imaging-account-summary-heading"
              className="flex flex-col rounded-xl border bg-card p-5 sm:p-6"
            >
              <div className="flex items-start gap-2.5">
                <ShieldCheck
                  className="mt-0.5 size-5 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <div>
                  <h2
                    id="imaging-account-summary-heading"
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
                    { label: "Tên hiển thị", value: name },
                    {
                      label: "Tên đăng nhập",
                      value: account.username || "Chưa cập nhật",
                    },
                    {
                      label: "Vai trò",
                      value: "Kỹ thuật viên chẩn đoán hình ảnh",
                    },
                    {
                      label: "Trạng thái",
                      value: account.status ? (
                        <StatusBadge tone={isActive ? "success" : "neutral"}>
                          {isActive ? "Đang hoạt động" : "Đã khóa"}
                        </StatusBadge>
                      ) : (
                        "Đang hoạt động"
                      ),
                    },
                  ]}
                />
              </div>
            </section>
          </div>
        </div>
      ) : null}
    </div>
  );
}
