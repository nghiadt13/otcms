"use client";

import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { PortalNoProfileState } from "@/components/patient/PortalEmptyState";
import { PortalPageHeader } from "@/components/patient/PortalPageHeader";
import { ProfileScopeSelect } from "@/components/patient/ProfileScopeSelect";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useLinkedProfiles } from "@/hooks/useLinkedProfiles";
import { messageFromError } from "@/lib/messages/appMessages";
import { PATIENT_ROUTES } from "@/lib/routes/patientRoutes";
import {
  listPatientImagingHistory,
  type PatientImagingHistoryItem,
} from "../api/patientImagingHistoryApi";
import {
  formatImagingStatusLabel,
  formatImagingTypeLabel,
  imagingStatusTone,
} from "./imagingLabels";
import { ImagingViewerLauncher } from "./ImagingViewerLauncher";
import { formatImagingDisplayCode } from "./patientIdentityPresentation";

export function PatientImagingStudyDetailScreen({
  studyRef,
  initialProfileId,
}: {
  studyRef: string;
  initialProfileId?: string;
}) {
  const router = useRouter();
  const linked = useLinkedProfiles();
  const [profileId, setProfileId] = useState(initialProfileId ?? "");
  const [reload, setReload] = useState(0);
  const [fetched, setFetched] = useState<{
    key: string;
    item: PatientImagingHistoryItem | null;
  } | null>(null);
  const [errorState, setErrorState] = useState<{
    key: string;
    message: string;
  } | null>(null);

  const visitProfile = linked.profiles.find(
    (profile) => profile.id === initialProfileId,
  );
  const selectedProfileId =
    linked.profiles.find((profile) => profile.id === profileId)?.id ??
    (linked.profiles.length === 1 ? linked.profiles[0].id : "");
  const profileKey = linked.profiles.map((p) => p.id).join(",");
  const activeKey =
    linked.loading || linked.profiles.length === 0
      ? ""
      : selectedProfileId
        ? `one:${selectedProfileId}:${studyRef}:${reload}`
        : `all:${profileKey}:${studyRef}:${reload}`;

  useEffect(() => {
    if (!activeKey) return;
    const controller = new AbortController();

    if (selectedProfileId) {
      listPatientImagingHistory(selectedProfileId, 0, 100, controller.signal)
        .then((page) => {
          if (controller.signal.aborted) return;
          setFetched({
            key: activeKey,
            item:
              page.items.find((candidate) => candidate.studyRef === studyRef) ??
              null,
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
        linked.profiles.map((profile) =>
          listPatientImagingHistory(profile.id, 0, 100, controller.signal),
        ),
      )
        .then((pages) => {
          if (controller.signal.aborted) return;
          const match =
            pages
              .flatMap((page) => page.items)
              .find((candidate) => candidate.studyRef === studyRef) ?? null;
          setFetched({ key: activeKey, item: match });
          setErrorState(null);
        })
        .catch((cause: unknown) => {
          if (!controller.signal.aborted) {
            setErrorState({ key: activeKey, message: messageFromError(cause) });
          }
        });
    }

    return () => controller.abort();
  }, [activeKey, linked.profiles, selectedProfileId, studyRef]);

  function selectProfile(nextProfileId: string | undefined) {
    setProfileId(nextProfileId ?? "");
    setErrorState(null);
  }

  if (linked.loading) {
    return (
      <div role="status" aria-label="Đang tải hồ sơ" className="space-y-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-52 w-full rounded-xl" />
      </div>
    );
  }
  if (linked.error) return <p role="alert">{linked.error}</p>;
  if (linked.profiles.length === 0) return <PortalNoProfileState />;

  const error = errorState?.key === activeKey ? errorState.message : null;
  const isLoading =
    Boolean(activeKey) && fetched?.key !== activeKey && error === null;
  const item = fetched?.key === activeKey ? fetched.item : null;

  function handleBack() {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
      return;
    }
    router.push(PATIENT_ROUTES.images);
  }

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={handleBack}
        className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md text-base font-semibold text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ArrowLeft aria-hidden className="size-5" />
        Quay lại
      </button>
      <PortalPageHeader title="Chi tiết ảnh chẩn đoán" />
      {visitProfile ? (
        <p className="text-base font-medium">{visitProfile.fullName}</p>
      ) : linked.profiles.length > 1 ? (
        <ProfileScopeSelect
          profiles={linked.profiles}
          value={selectedProfileId || undefined}
          onChange={selectProfile}
        />
      ) : null}
      {isLoading ? (
        <div
          role="status"
          aria-label="Đang tải chi tiết ảnh chẩn đoán"
          className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-xs"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
          <Skeleton className="h-10 w-44" />
        </div>
      ) : null}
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
      {!isLoading && !error && fetched?.key === activeKey && !item ? (
        <p role="alert">Không tìm thấy ảnh chẩn đoán trong hồ sơ của bạn.</p>
      ) : null}
      {item ? (
        <article className="space-y-5 rounded-xl border border-border bg-card p-5 shadow-xs">
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">Mã chỉ định</dt>
              <dd className="font-mono">
                {formatImagingDisplayCode("CD", item.requestId)}
              </dd>
            </div>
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
                <dt className="text-muted-foreground">Phiên bản kết luận</dt>
                <dd>{item.findingsVersion}</dd>
              </div>
            ) : null}
          </dl>
          {item.findingsText ? (
            <section className="space-y-2 border-t pt-4">
              <h2 className="font-semibold">Kết luận</h2>
              <p>{item.findingsText}</p>
            </section>
          ) : null}
          {item.studyRef ? (
            <section className="space-y-3 border-t pt-4">
              <h2 className="font-semibold">Ảnh chụp chiếu</h2>
              <ImagingViewerLauncher
                studyRef={item.studyRef}
                purpose="PATIENT_VIEW"
              />
            </section>
          ) : null}
        </article>
      ) : null}
    </div>
  );
}
