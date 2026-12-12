"use client";

import { BookOpenText, Save } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { apiRequest } from "@/lib/api/client";
import { messageFromError } from "@/lib/messages/appMessages";
import { cn } from "@/lib/utils";
import {
  INTRODUCTION_MAX,
  trimDoctorIntroduction,
  validateDoctorIntroduction,
  type DoctorIntroduction as Introduction,
  type DoctorIntroductionErrors,
} from "../schema/doctorIntroductionRules";

const endpoint = "/api/v1/me/doctor-introduction";
const fields = {
  specialties: "Chuyên khoa",
  qualifications: "Bằng cấp, trình độ",
  biography: "Tiểu sử, giới thiệu",
} satisfies Record<keyof Introduction, string>;

export function DoctorIntroductionForm() {
  const [profile, setProfile] = useState<Introduction | null>(null);
  const [savedProfile, setSavedProfile] = useState<Introduction | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<DoctorIntroductionErrors>({});
  const [status, setStatus] = useState<{
    type: "saved" | "failed";
    message: string;
  } | null>(null);
  const hasChanges = Boolean(
    profile &&
    savedProfile &&
    (Object.keys(fields) as (keyof Introduction)[]).some(
      (field) => profile[field] !== savedProfile[field],
    ),
  );

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<Introduction>(endpoint, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) {
          setProfile(data);
          setSavedProfile(data);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadFailed(true);
      });
    return () => controller.abort();
  }, [attempt]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile || saving) return;
    const found = validateDoctorIntroduction(profile);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setSaving(true);
    setStatus(null);
    try {
      const saved = await apiRequest<Introduction>(endpoint, {
        method: "PUT",
        body: JSON.stringify(trimDoctorIntroduction(profile)),
      });
      setProfile(saved);
      setSavedProfile(saved);
      setStatus({ type: "saved", message: "Đã lưu giới thiệu công khai." });
    } catch (error) {
      setStatus({
        type: "failed",
        message: `Không lưu được giới thiệu. ${messageFromError(error)}`,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      aria-labelledby="doctor-introduction-title"
      className="@container min-w-0 rounded-xl border bg-card p-4 md:p-5"
    >
      <div className="mb-5 flex items-start gap-3 border-b pb-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/5 text-primary">
          <BookOpenText aria-hidden className="size-5" />
        </span>
        <div className="min-w-0 space-y-1">
          <h2 id="doctor-introduction-title" className="text-lg font-semibold">
            Giới thiệu công khai
          </h2>
          <p className="text-sm text-muted-foreground">
            Nội dung này xuất hiện trên hồ sơ bác sĩ mà bệnh nhân có thể xem.
          </p>
        </div>
      </div>
      {loadFailed ? (
        <div className="mt-4 space-y-2">
          <p role="alert" className="text-sm text-destructive">
            Không tải được hồ sơ bác sĩ.
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setLoadFailed(false);
              setAttempt((value) => value + 1);
            }}
          >
            Tải lại thông tin
          </Button>
        </div>
      ) : profile ? (
        <form className="space-y-5" onSubmit={save}>
          <div className="grid gap-4 @2xl:grid-cols-2">
            {(Object.keys(fields) as (keyof Introduction)[]).map((field) => {
              const id = `doctor-introduction-${field}`;
              const description = [
                field === "specialties" ? "specialties-help" : null,
                `${id}-count`,
                errors[field] ? `${id}-error` : null,
              ]
                .filter(Boolean)
                .join(" ");

              return (
                <div
                  key={field}
                  className={cn(
                    "min-w-0 space-y-2 text-sm",
                    field === "biography" && "@2xl:col-span-2",
                  )}
                >
                  <label className="block font-medium" htmlFor={id}>
                    {fields[field]}
                  </label>
                  <Textarea
                    id={id}
                    disabled={saving}
                    value={profile[field]}
                    maxLength={INTRODUCTION_MAX[field]}
                    rows={field === "biography" ? 6 : 3}
                    aria-invalid={errors[field] ? true : undefined}
                    aria-describedby={description}
                    onChange={(event) => {
                      setProfile({ ...profile, [field]: event.target.value });
                      setErrors((current) => ({
                        ...current,
                        [field]: undefined,
                      }));
                      setStatus(null);
                    }}
                  />
                  <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    {field === "specialties" ? (
                      <span id="specialties-help">
                        Phân tách các chuyên khoa bằng dấu phẩy.
                      </span>
                    ) : null}
                    <span id={`${id}-count`} className="ml-auto tabular-nums">
                      {profile[field].length}/{INTRODUCTION_MAX[field]}
                    </span>
                  </div>
                  {errors[field] ? (
                    <span
                      id={`${id}-error`}
                      role="alert"
                      className="block text-xs font-normal text-destructive"
                    >
                      {errors[field]}
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="submit"
                className="h-11"
                disabled={saving || !hasChanges}
              >
                <Save aria-hidden />
                {saving ? "Đang lưu..." : "Lưu giới thiệu"}
              </Button>
              {hasChanges ? (
                <Button
                  type="button"
                  variant="outline"
                  className="h-11"
                  disabled={saving}
                  onClick={() => {
                    setProfile(savedProfile);
                    setErrors({});
                    setStatus(null);
                  }}
                >
                  Hủy thay đổi
                </Button>
              ) : null}
            </div>
            {hasChanges ? (
              <p className="text-sm text-muted-foreground" aria-live="polite">
                Bạn có thay đổi chưa lưu.
              </p>
            ) : null}
          </div>
          {status ? (
            <p
              role={status.type === "saved" ? "status" : "alert"}
              className={
                status.type === "failed"
                  ? "text-sm text-destructive"
                  : "text-sm text-success"
              }
            >
              {status.message}
            </p>
          ) : null}
        </form>
      ) : (
        <p className="text-sm text-muted-foreground" role="status">
          Đang tải hồ sơ bác sĩ...
        </p>
      )}
    </section>
  );
}
