"use client";

import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import {
  groupTimesByPeriod,
  type BookingSelection,
  type BookingSelectionAction,
  type BookingStepStates,
} from "../../../schema/bookingSelection";
import type { DoctorRef } from "../../../types/appointment";
import type {
  BookableService,
  LoadBookingDoctorProfiles,
  OpenDay,
  OpenTime,
} from "../../../types/booking";
import { DateStrip } from "../DateStrip";
import { BookingLoadError } from "../BookingLoadError";
import { DoctorChoice } from "../DoctorChoice";
import { ServicePicker } from "../ServicePicker";
import { TimeSlotGrid } from "../TimeSlotGrid";
import type { Dispatch } from "react";

function NoAvailability() {
  return (
    <p role="status" className="text-sm text-muted-foreground">
      Hiện chưa có lịch khám phù hợp. Vui lòng chọn bác sĩ hoặc dịch vụ khác.
    </p>
  );
}

export interface BookingScheduleStepProps {
  steps: BookingStepStates;
  selection: BookingSelection;
  dispatch: Dispatch<BookingSelectionAction>;
  services: readonly BookableService[];
  servicesLoading: boolean;
  servicesFailed: boolean;
  onRetryServices: () => void;
  days: readonly OpenDay[] | null;
  timesLoading: boolean;
  timesFailed: boolean;
  onRetryTimes: () => void;
  dayTimes: readonly OpenTime[];
  doctors: readonly DoctorRef[];
  loadDoctorProfiles?: LoadBookingDoctorProfiles;
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] gap-3 border-t pt-6 first:border-t-0 first:pt-0 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200">
      <h3 className="text-base font-semibold">{title}</h3>
      {children}
    </section>
  );
}

export function BookingScheduleStep(props: BookingScheduleStepProps) {
  const { steps, selection, dispatch, dayTimes } = props;
  const groups = groupTimesByPeriod([...dayTimes].sort((a, b) =>
    Date.parse(a.startAt) - Date.parse(b.startAt),
  ));

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <Part title="Loại khám">
        <ServicePicker
          services={props.services}
          loading={props.servicesLoading}
          failed={props.servicesFailed}
          value={selection.serviceId}
          onChange={(serviceId) =>
            dispatch({ type: "selectService", serviceId })
          }
          onRetry={props.onRetryServices}
          variant="patient"
          label="Dịch vụ khám"
        />
      </Part>

      {steps.doctor !== "hidden" ? (
        <Part title="Bác sĩ khám">
          {props.timesLoading ? (
            <div role="status" className="grid gap-2">
              <span className="text-sm text-muted-foreground">
                Đang tải bác sĩ và lịch trống…
              </span>
              <Skeleton className="h-12 rounded-lg" />
            </div>
          ) : props.timesFailed ? (
            <BookingLoadError
              message="Không tải được bác sĩ và lịch trống."
              onRetry={props.onRetryTimes}
              variant="patient"
            />
          ) : props.doctors.length > 0 ? (
            <DoctorChoice
              doctors={props.doctors}
              value={selection.doctor?.id ?? null}
              onChange={(id) => {
                const doctor = props.doctors.find((item) => item.id === id);
                if (doctor) dispatch({ type: "selectDoctor", doctor });
              }}
              loadProfiles={props.loadDoctorProfiles}
              variant="patient"
              label="Bác sĩ khám"
            />
          ) : (
            <NoAvailability />
          )}
        </Part>
      ) : null}

      {steps.date !== "hidden" && props.days ? (
        <Part title="Ngày khám">
          {props.days.length > 0 ? (
            <DateStrip
              days={props.days}
              selected={selection.date}
              onSelect={(date) => dispatch({ type: "selectDate", date })}
              variant="patient"
              label="Ngày khám"
            />
          ) : (
            <NoAvailability />
          )}
        </Part>
      ) : null}

      {steps.time !== "hidden" ? (
        <Part title="Giờ khám">
            <TimeSlotGrid
              morning={groups.morning}
              afternoon={groups.afternoon}
              loading={props.timesLoading}
              dayClosed={dayTimes.length === 0}
              value={selection.startAt}
              onChange={(startAt) => dispatch({ type: "selectTime", startAt })}
              variant="patient"
              label="Giờ khám"
            />
        </Part>
      ) : null}
    </div>
  );
}
