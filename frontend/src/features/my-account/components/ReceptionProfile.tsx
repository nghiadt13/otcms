"use client";

import { Briefcase } from "lucide-react";
import { useEffect, useState } from "react";
import { DetailList } from "@/components/admin/DetailList";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { apiRequest } from "@/lib/api/client";

type Profile = { displayName: string; workContact: string | null };

export function ReceptionProfile() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<{ profile: Profile | null }>("/api/v1/me/staff-profile", {
      signal: controller.signal,
    })
      .then((result) => {
        if (!controller.signal.aborted) {
          setProfile(result.profile);
          setState("ready");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setState("error");
      });
    return () => controller.abort();
  }, [attempt]);

  return (
    <section
      aria-labelledby="work-profile-heading"
      className="flex flex-col rounded-xl border bg-card p-5 sm:p-6"
    >
      <div className="flex items-start gap-2.5">
        <Briefcase
          className="mt-0.5 size-5 shrink-0 text-primary"
          aria-hidden="true"
        />
        <div>
          <h2 id="work-profile-heading" className="text-lg font-semibold">
            Hồ sơ công việc
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Thông tin do quản trị viên cập nhật.
          </p>
        </div>
      </div>
      <div className="mt-5 flex-1">
        {state === "loading" ? (
          <Skeleton className="h-16 w-full" />
        ) : state === "error" ? (
          <div role="alert" className="text-sm text-destructive">
            <p>Không tải được hồ sơ công việc. Vui lòng thử lại.</p>
            <Button
              variant="outline"
              className="mt-3"
              onClick={() => {
                setState("loading");
                setAttempt((value) => value + 1);
              }}
            >
              Thử lại
            </Button>
          </div>
        ) : profile ? (
          <DetailList
            items={[
              { label: "Họ tên", value: profile.displayName },
              {
                label: "Liên hệ công việc",
                value: profile.workContact?.trim() || "Chưa cập nhật",
              },
            ]}
          />
        ) : (
          <p className="text-sm text-muted-foreground">
            Chưa có hồ sơ công việc. Vui lòng liên hệ quản trị viên để cập nhật.
          </p>
        )}
      </div>
    </section>
  );
}
