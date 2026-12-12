"use client";

import { useEffect, useState } from "react";
import {
  ACCOUNT_AVATAR_CHANGED_EVENT,
  loadAccountAvatarUrl,
} from "@/lib/auth/accountAvatarCache";

/**
 * Object URL ảnh đại diện của tài khoản đang đăng nhập, để header/menu hiện cùng ảnh với màn tài
 * khoản. `null` khi chưa đăng nhập, tài khoản chưa có ảnh (`avatarUrl` của /me rỗng) hoặc tải hỏng.
 * Đổi ảnh: `avatarUrl` của /me là đường dẫn cố định nên không đổi theo ảnh; hook tải lại ảnh khi
 * nghe `ACCOUNT_AVATAR_CHANGED_EVENT` (cache đã bị xóa trước khi sự kiện phát).
 */
export function useAccountAvatarUrl(
  account: { id: string; avatarUrl?: string | null } | null,
): string | null {
  const accountId = account?.id ?? null;
  const avatarKey = account?.avatarUrl ?? null;
  const [loaded, setLoaded] = useState<{ key: string; url: string | null }>();
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const onChanged = () => setVersion((n) => n + 1);
    window.addEventListener(ACCOUNT_AVATAR_CHANGED_EVENT, onChanged);
    return () =>
      window.removeEventListener(ACCOUNT_AVATAR_CHANGED_EVENT, onChanged);
  }, []);

  const key = `${accountId}|${avatarKey}|${version}`;

  useEffect(() => {
    if (!accountId || !avatarKey) return;
    let active = true;
    loadAccountAvatarUrl(accountId).then((url) => {
      if (active) setLoaded({ key, url });
    });
    return () => {
      active = false;
    };
  }, [accountId, avatarKey, key]);

  if (!accountId || !avatarKey) return null;
  return loaded?.key === key ? loaded.url : null;
}
