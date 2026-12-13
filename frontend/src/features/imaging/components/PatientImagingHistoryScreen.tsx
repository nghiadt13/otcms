"use client";

import { useEffect, useState } from "react";
import NextLink from "next/link";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { PortalEmptyState } from "@/components/patient/PortalEmptyState";
import { PortalPageHeader } from "@/components/patient/PortalPageHeader";
import { PortalPagination } from "@/components/patient/PortalPagination";
import { ProfileScopeSelect } from "@/components/patient/ProfileScopeSelect";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useLinkedProfiles } from "@/hooks/useLinkedProfiles";
import { messageFromError } from "@/lib/messages/appMessages";
import {
  listPatientImagingHistory,
  type PatientImagingHistoryItem,
} from "../api/patientImagingHistoryApi";
import {
  formatImagingStatusLabel,
  formatImagingTypeLabel,
  imagingStatusTone,
} from "./imagingLabels";
import { formatImagingDisplayCode } from "./patientIdentityPresentation";

type HistoryEntry = PatientImagingHistoryItem & {
  profileId: string;
  profileName?: string;
};

function HistorySkeleton() {
  return (
    <div
      role="status"
      aria-label="Đang tải lịch sử ảnh chẩn đoán"
      className="space-y-4"
    >
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-36 w-full rounded-xl" />
      <Skeleton className="h-36 w-full rounded-xl" />
    </div>
  );
}

export function PatientImagingHistoryScreen() {
  const linked = useLinkedProfiles();
  const [profileId, setProfileId] = useState("");
  const [page, setPage] = useState(0);
  const [reload, setReload] = useState(0);
  const [fetched, setFetched] = useState<{
    key: string;
    items: HistoryEntry[];
    totalElements: number;
  } | null>(null);
  const [errorState, setErrorState] = useState<{
    key: string;
    message: string;
  } | null>(null);

  const selectedProfileId =
    profileId || (linked.profiles.length === 1 ? linked.profiles[0].id : "");
  const isSingleProfile = Boolean(selectedProfileId);
  const profileKey = linked.profiles.map((p) => p.id).join(",");
  const activeKey =
    linked.loading || linked.profiles.length === 0
      ? ""
      : isSingleProfile
        ? `one:${selectedProfileId}:${page}:${reload}`
        : `all:${profileKey}:${reload}`;

  useEffect(() => {
    if (!activeKey) return;
    const controller = new AbortController();

    if (selectedProfileId) {
      const profile = linked.profiles.find((p) => p.id === selectedProfileId);
      listPatientImagingHistory(selectedProfileId, page, 20, controller.signal)
        .then((res) => {
          if (controller.signal.aborted) return;
          setFetched({
            key: activeKey,
            items: res.items.map((item) => ({
              ...item,
              profileId: selectedProfileId,
              profileName: profile?.fullName,
            })),
            totalElements: res.totalElements,
          });
          setErrorState(null);
        })
        .catch((cause: unknown) => {
          if (!controller.signal.aborted) {
            setErrorState({ key: activeKey, message: messageFromError(cause) });
          }
        });
    } else {
      Promise.all(
        linked.profiles.map(async (profile) => {
          const res = await listPatientImagingHistory(
            profile.id,
            0,
            100,
            controller.signal,
          );
          return res.items.map((item) => ({
            ...item,
            profileId: profile.id,
            profileName: profile.fullName,
          }));
        }),
      )
        .then((groups) => {
          if (controller.signal.aborted) return;
          const seen = new Set<string>();
          const combined: HistoryEntry[] = [];
          for (const entry of groups.flat()) {
            if (seen.has(entry.requestId)) continue;
            seen.add(entry.requestId);
            combined.push(entry);
          }
          setFetched({
            key: activeKey,
            items: combined,
            totalElements: combined.length,
          });
          setErrorState(null);
        })
        .catch((cause: unknown) => {
          if (!controller.signal.aborted) {
            setErrorState({ key: activeKey, message: messageFromError(cause) });
          }
        });
    }

    return () => controller.abort();
  }, [activeKey, linked.profiles, page, selectedProfileId]);

  function selectProfile(nextProfileId: string | undefined) {
    setProfileId(nextProfileId ?? "");
    setPage(0);
    setErrorState(null);
  }

  const error = errorState?.key === activeKey ? errorState.message : null;
  const isLoading =
    Boolean(activeKey) && fetched?.key !== activeKey && error === null;
  const loadedItems = fetched?.key === activeKey ? fetched.items : [];
  const totalElements = fetched?.key === activeKey ? fetched.totalElements : 0;
  const pagedItems = isSingleProfile
    ? loadedItems
    : loadedItems.slice(page * 20, (page + 1) * 20);
  const totalPages = Math.ceil(totalElements / 20);
  const firstItem = totalElements === 0 ? 0 : page * 20 + 1;
  const lastItem = Math.min((page + 1) * 20, totalElements);

  return (
    <div className="space-y-6">
      <PortalPageHeader title="Ảnh chẩn đoán" />
      {linked.loading ? (
        <div role="status" aria-label="Đang tải hồ sơ" className="space-y-4">
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="h-36 w-full rounded-xl" />
        </div>
      ) : linked.error ? (
        <div role="alert" className="space-y-3">
          <p>{linked.error}</p>
          <Button variant="outline" onClick={linked.reload}>
            Thử lại
          </Button>
        </div>
      ) : linked.profiles.length === 0 ? (
        <PortalEmptyState>
          Chưa có kết quả chẩn đoán hình ảnh nào.
        </PortalEmptyState>
      ) : (
        <>
          <ProfileScopeSelect
            profiles={linked.profiles}
            value={profileId || undefined}
            onChange={selectProfile}
          />
          {isLoading ? <HistorySkeleton /> : null}
          {error ? (
            <div role="alert" className="space-y-3">
              <p>{error}</p>
              <Button
                variant="outline"
                onClick={() => {
                  setErrorState(null);
                  setReload((value) => value + 1);
                }}
              >
                Thử lại
              </Button>
            </div>
          ) : null}
          {!isLoading &&
          !error &&
          fetched?.key === activeKey &&
          pagedItems.length === 0 ? (
            <PortalEmptyState>
              {selectedProfileId
                ? "Chưa có kết quả chẩn đoán hình ảnh được cấp cho hồ sơ này."
                : "Chưa có kết quả chẩn đoán hình ảnh nào."}
            </PortalEmptyState>
          ) : null}
          {!isLoading &&
          !error &&
          fetched?.key === activeKey &&
          pagedItems.length > 0 ? (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Hiển thị {firstItem}–{lastItem} / {totalElements} kết quả
              </p>
              {pagedItems.map((item) => (
                <article
                  key={item.requestId}
                  className="space-y-3 rounded-xl border border-border bg-card p-5 shadow-xs"
                >
                  <dl className="grid gap-3 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-muted-foreground">Mã chỉ định</dt>
                      <dd className="font-mono">
                        {formatImagingDisplayCode("CD", item.requestId)}
                      </dd>
                    </div>
                    {!selectedProfileId && item.profileName ? (
                      <div>
                        <dt className="text-muted-foreground">Người khám</dt>
                        <dd>{item.profileName}</dd>
                      </div>
                    ) : null}
                    <div>
                      <dt className="text-muted-foreground">Loại ảnh</dt>
                      <dd>{formatImagingTypeLabel(item.imagingType)}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Trạng thái</dt>
                      <dd className="mt-0.5">
                        <StatusBadge tone={imagingStatusTone(item.status)}>
                          {formatImagingStatusLabel(item.status)}
                        </StatusBadge>
                      </dd>
                    </div>
                    {item.findingsVersion !== null ? (
                      <div>
                        <dt className="text-muted-foreground">
                          Phiên bản kết luận
                        </dt>
                        <dd>{item.findingsVersion}</dd>
                      </div>
                    ) : null}
                  </dl>
                  {item.findingsText ? (
                    <p className="border-t pt-3">{item.findingsText}</p>
                  ) : null}
                  {item.studyRef ? (
                    <div className="border-t pt-3">
                      <NextLink
                        className="text-primary underline underline-offset-4"
                        href={`/portal/images/${encodeURIComponent(item.studyRef)}?profileId=${encodeURIComponent(item.profileId)}`}
                      >
                        Xem chi tiết và hình ảnh
                      </NextLink>
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Hình ảnh chưa được phát hành để xem.
                    </p>
                  )}
                </article>
              ))}
              <PortalPagination
                label="Phân trang lịch sử ảnh"
                loading={isLoading}
                onPageChange={(next) => {
                  setErrorState(null);
                  setPage(next);
                }}
                page={page}
                totalPages={totalPages}
              />
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
