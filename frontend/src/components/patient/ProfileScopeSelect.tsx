"use client";

import { User, Users } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { OtcmsBrandMark } from "@/components/brand/OtcmsBrandMark";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useAccountAvatarUrl } from "@/hooks/useAccountAvatarUrl";
import { useCurrentAccount } from "@/hooks/useCurrentAccount";
import { CARE_RELATIONSHIP_LABELS } from "@/lib/domain/careRelationship";
import type { LinkedProfile } from "@/lib/patient-scope/types";

/** Ảnh đại diện của chính tài khoản (như menu trái); chưa có ảnh thì hiện icon người. */
function SelfAvatar() {
  const current = useCurrentAccount();
  const avatarUrl = useAccountAvatarUrl(
    current.status === "signedIn" ? current.account : null,
  );
  return (
    <Avatar className="size-full">
      {avatarUrl ? <AvatarImage alt="" src={avatarUrl} /> : null}
      <AvatarFallback aria-hidden className="bg-transparent text-inherit">
        <User className="size-6" />
      </AvatarFallback>
    </Avatar>
  );
}

function PersonOption({
  name,
  checked,
  onSelect,
  avatar,
  title,
  subtitle,
}: {
  name: string;
  checked: boolean;
  onSelect: () => void;
  avatar: ReactNode;
  title: string;
  subtitle?: string;
}) {
  return (
    <label className="group flex w-28 shrink-0 cursor-pointer flex-col items-center gap-1.5 text-center">
      <input
        checked={checked}
        className="peer sr-only"
        name={name}
        onChange={onSelect}
        type="radio"
      />
      <span
        aria-hidden
        className="flex size-14 items-center justify-center overflow-hidden rounded-full border-2 border-transparent bg-muted text-muted-foreground transition-colors group-hover:bg-muted/70 peer-checked:border-primary peer-checked:bg-primary/10 peer-checked:text-primary peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background motion-reduce:transition-none"
      >
        {avatar}
      </span>
      {/* Chưa chọn: tên dài cắt bằng "…" (rê chuột xem đủ qua title). Đang chọn: hiện đủ tên. */}
      <span
        className="block w-full truncate text-sm font-medium peer-checked:overflow-visible peer-checked:text-clip peer-checked:text-primary peer-checked:whitespace-normal peer-checked:[overflow-wrap:anywhere]"
        title={title}
      >
        {title}
      </span>
      {subtitle ? (
        <span className="-mt-1 block w-full truncate text-xs text-muted-foreground peer-checked:overflow-visible peer-checked:text-clip peer-checked:whitespace-normal">
          {subtitle}
        </span>
      ) : null}
    </label>
  );
}

/**
 * Chọn "người khám" ở đầu trang khi tài khoản có từ hai hồ sơ trở lên: hàng ảnh đại diện (Tất cả +
 * từng hồ sơ), cuộn ngang khi hẹp. `value` rỗng là "Tất cả". Component không tự đọc router: trang giữ
 * giá trị trên URL `?profileId=` và truyền xuống. `includeAll={false}` bỏ ô "Tất cả" (màn bắt buộc chọn
 * một hồ sơ). Dùng radio thật nên phím mũi tên và trình đọc màn hình hoạt động như nhóm chọn một.
 */
export function ProfileScopeSelect({
  profiles,
  value: profileId,
  onChange,
  includeAll = true,
}: {
  profiles: LinkedProfile[];
  value: string | undefined;
  onChange: (profileId: string | undefined) => void;
  includeAll?: boolean;
}) {
  const groupName = useId();
  const labelId = useId();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [overflowing, setOverflowing] = useState(false);

  // Chỉ nhắc "vuốt ngang" khi hàng thật sự dài hơn khung.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const check = () => setOverflowing(el.scrollWidth > el.clientWidth + 1);
    check();
    const observer = new ResizeObserver(check);
    observer.observe(el);
    return () => observer.disconnect();
  }, [profiles.length]);

  if (profiles.length <= 1) return null;

  return (
    <div>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <p className="text-base font-semibold" id={labelId}>
          Người khám
        </p>
        {overflowing ? (
          <span className="text-sm text-muted-foreground">
            Vuốt ngang để xem thêm
          </span>
        ) : null}
      </div>
      <div
        aria-labelledby={labelId}
        className="-mx-1 flex items-start gap-2 overflow-x-auto px-1 py-1"
        ref={scrollRef}
        role="radiogroup"
      >
        {includeAll ? (
          <PersonOption
            avatar={<Users className="size-6" />}
            checked={!profileId}
            name={groupName}
            onSelect={() => onChange(undefined)}
            title="Tất cả"
          />
        ) : null}
        {profiles.map((profile) => (
          <PersonOption
            avatar={
              profile.relationship === "SELF" ? (
                <SelfAvatar />
              ) : (
                <OtcmsBrandMark className="size-full" />
              )
            }
            checked={profileId === profile.id}
            key={profile.id}
            name={groupName}
            onSelect={() => onChange(profile.id)}
            subtitle={CARE_RELATIONSHIP_LABELS[profile.relationship]}
            title={profile.fullName}
          />
        ))}
      </div>
    </div>
  );
}
