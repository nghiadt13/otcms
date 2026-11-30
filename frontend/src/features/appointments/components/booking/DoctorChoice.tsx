"use client";

import { useEffect, useId, useState } from "react";
import { UserRound } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { DoctorRef } from "../../types/appointment";
import type {
  BookingVariant,
  LoadBookingDoctorProfiles,
} from "../../types/booking";
import { bookingSize } from "./bookingSizes";

export function DoctorChoice({
  doctors,
  value,
  onChange,
  loadProfiles,
  variant,
  label,
}: {
  doctors: readonly DoctorRef[];
  value: string | null;
  onChange: (doctorId: string) => void;
  loadProfiles?: LoadBookingDoctorProfiles;
  variant: BookingVariant;
  label: string;
}) {
  const sizes = bookingSize(variant);
  const groupId = useId();
  const [profiles, setProfiles] = useState<
    Awaited<ReturnType<LoadBookingDoctorProfiles>>["items"]
  >([]);
  useEffect(() => {
    if (!loadProfiles) return;
    const controller = new AbortController();
    loadProfiles(controller.signal)
      .then(({ items }) => {
        if (!controller.signal.aborted) setProfiles(items);
      })
      // Availability supplies the names and remains usable if the directory fails.
      .catch(() => undefined);
    return () => controller.abort();
  }, [loadProfiles]);

  return (
    <div className="grid gap-3">
      <p className={sizes.detail}>
        Chọn bác sĩ để xem ngày và giờ khám còn trống.
      </p>
      <RadioGroup
        aria-label={label}
        aria-required="true"
        value={value ?? ""}
        onValueChange={onChange}
        className="gap-0 divide-y rounded-lg border"
      >
        {doctors.map((doctor) => {
          const id = `${groupId}-${doctor.id}`;
          const profile = profiles.find((item) => item.id === doctor.id);
          const selected = doctor.id === value;
          return (
            <div
              key={doctor.id}
              className={`flex items-center gap-3 px-3 first:rounded-t-lg last:rounded-b-lg ${selected ? "bg-secondary" : ""}`}
            >
              <RadioGroupItem id={id} value={doctor.id} />
              <Label
                htmlFor={id}
                className={`min-w-0 flex-1 cursor-pointer gap-3 py-2 font-normal ${sizes.body}`}
              >
                <Avatar aria-hidden="true">
                  {profile?.photoUrl ? (
                    <AvatarImage src={profile.photoUrl} alt="" />
                  ) : null}
                  <AvatarFallback>
                    <UserRound size={16} />
                  </AvatarFallback>
                </Avatar>
                <span className="grid min-w-0 gap-1">
                  <span
                    className={
                      selected ? "font-semibold text-primary" : undefined
                    }
                  >
                    {doctor.fullName}
                  </span>
                  {profile?.specialties.length ? (
                    <span className={sizes.detail}>
                      {profile.specialties.join(", ")}
                    </span>
                  ) : null}
                </span>
              </Label>
            </div>
          );
        })}
      </RadioGroup>
    </div>
  );
}
