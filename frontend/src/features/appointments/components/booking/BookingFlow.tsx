"use client";

import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { ApiError, isApiError } from "@/lib/api/apiError";
import { notifyError, notifySuccess } from "@/lib/messages/notify";
import { createAppointment as createLiveAppointment } from "../../api/bookingLiveApi";
import { clearPayOsIdempotencyKeys } from "../../api/clearPayOsIdempotencyKeys";
import { useBookableServices } from "../../hooks/useBookableServices";
import { useOpenTimes } from "../../hooks/useOpenTimes";
import {
  bookingSelectionReducer,
  bookingStepStates,
  daysForDoctor,
  doctorsWithOpenTimes,
  initialBookingSelection,
  preferredOpenDay,
  preselectedPatientId,
  upcomingDays,
  type BookingSelection,
  type BookingSelectionAction,
} from "../../schema/bookingSelection";
import { resolvePreselectedSlot } from "../../schema/bookingPreselect";
import type { BookingPreference } from "@/lib/routes/bookingSlotLink";
import { bookingSubmitOutcome } from "../../schema/bookingSubmitOutcome";
import type {
  BookedAppointment,
  BookingPatient,
  PaymentRenderer,
  LoadBookingDoctorProfiles,
} from "../../types/booking";
import type { WizardStepKey } from "../../schema/bookingWizard";
import { PaymentOfferStep } from "./PaymentOfferStep";
import { BookingWizard } from "./wizard/BookingWizard";

// Luồng đặt lịch bệnh nhân; markup wizard nằm ở BookingWizard.

export type BookingFlowProps = {
  variant: "patient";
  patients: readonly BookingPatient[];
  renderPayment?: PaymentRenderer;
  loadDoctorProfiles?: LoadBookingDoctorProfiles;
  /** Khung giờ chọn sẵn từ link trang bác sĩ; chỉ áp dụng phần nào còn trống. */
  preselect?: BookingPreference | null;
  onBooked: (appointment: BookedAppointment) => void;
};

export function BookingFlow(props: BookingFlowProps) {
  const { onBooked } = props;
  const patients: BookingPatient[] = [...props.patients];
  const singlePatient = patients.length === 1 ? patients[0] : undefined;

  const [state, dispatch] = useReducer(
    bookingSelectionReducer,
    preselectedPatientId(undefined, patients),
    initialBookingSelection,
  );
  const [submitting, setSubmitting] = useState(false);
  // Lý do khám: chỉ khu bệnh nhân nhập (ở bước xác nhận của wizard).
  const [purpose, setPurpose] = useState("");
  // Bước hiện tại của wizard bệnh nhân.
  // With one patient already chosen and a preselected slot, open on the schedule step so the
  // preselected service, day, time and doctor are visible at once.
  const [wizardStep, setWizardStep] = useState<WizardStepKey>(() =>
    props.preselect && patients.length === 1 ? "schedule" : "patient",
  );
  // Preselected slot from the link, waiting to be applied. A ref, so applying or dropping it does not re-render.
  const pendingSlotRef = useRef<BookingPreference | null>(
    props.preselect ?? null,
  );
  // Lịch vừa tạo, đang ở bước thanh toán.
  const [booked, setBooked] = useState<BookedAppointment | null>(null);
  const renderPayment = props.renderPayment;
  const services = useBookableServices(true);

  // Lựa chọn của người dùng, hoặc hồ sơ duy nhất.
  const patientId = patients.some((patient) => patient.id === state.patientId)
    ? state.patientId
    : (singlePatient?.id ?? null);
  const selectedPatient = patients.find((patient) => patient.id === patientId);

  const times = useOpenTimes(
    state.serviceId,
    patientId,
    undefined,
    handleTimesError,
    true,
  );
  const availableDays = useMemo(
    () => (times.data ? upcomingDays(times.data) : null),
    [times.data],
  );
  const doctors = useMemo(
    () => (availableDays ? doctorsWithOpenTimes(availableDays) : []),
    [availableDays],
  );
  const doctorId = state.doctor?.id ?? null;
  const days =
    availableDays && doctorId ? daysForDoctor(availableDays, doctorId) : null;
  const selectedDay =
    days && state.date ? preferredOpenDay(days, state.date) : undefined;
  const selectedDate = selectedDay?.date ?? null;
  const dayTimes = selectedDay?.times ?? [];
  const timeAtStart =
    selectedDate === state.date
      ? dayTimes.find((time) => time.startAt === state.startAt)
      : undefined;
  const bookingDoctor = timeAtStart?.doctors.find(
    (doctor) => doctor.id === doctorId,
  );
  const currentDoctor = doctors.find((doctor) => doctor.id === doctorId);
  const selectedDoctor = currentDoctor ?? state.doctor;
  const selectableDoctors =
    state.doctor && !currentDoctor ? [...doctors, state.doctor] : doctors;
  const selection: BookingSelection = {
    ...state,
    patientId,
    date: selectedDate,
    startAt: bookingDoctor ? (timeAtStart?.startAt ?? null) : null,
    shiftId: timeAtStart?.shiftId ?? null,
  };
  const service = services.services.find(
    (item) => item.id === selection.serviceId,
  );
  const steps = bookingStepStates(selection, true);
  const ready = Boolean(patientId && service && timeAtStart && bookingDoctor);

  // Khi tải lại, chuyển ngày đã hết lịch sang ngày còn giờ sớm nhất.
  const hasDays = days !== null;
  useEffect(() => {
    if (!hasDays || !state.date) return;
    if (selectedDate !== state.date)
      dispatch(
        selectedDate
          ? { type: "selectDate", date: selectedDate }
          : { type: "reopen", step: "date" },
      );
    else if (state.startAt && !timeAtStart)
      dispatch({ type: "reopen", step: "time" });
  }, [hasDays, selectedDate, state.date, state.startAt, timeAtStart]);

  // Preselect step 1: pick the service from the link once a patient is known and the services are loaded.
  useEffect(() => {
    const pending = pendingSlotRef.current;
    if (!pending || patientId === null || state.serviceId !== null) return;
    if (services.loading) return;
    if (services.failed) {
      // The wizard already shows a retry block for a failed service list.
      pendingSlotRef.current = null;
      return;
    }
    if (!services.services.some((item) => item.id === pending.serviceId)) {
      pendingSlotRef.current = null;
      notifyError(new ApiError(400, { code: "MSG-29" }));
      return;
    }
    dispatch({ type: "selectService", serviceId: pending.serviceId });
  }, [
    patientId,
    state.serviceId,
    services.loading,
    services.failed,
    services.services,
  ]);

  // Preselect step 2: apply date, time and doctor once the open times of that service have loaded.
  // Anything that no longer exists is reported with its MSG code and left for the user to choose.
  useEffect(() => {
    const pending = pendingSlotRef.current;
    if (!pending || !availableDays || state.serviceId !== pending.serviceId)
      return;
    pendingSlotRef.current = null;
    if (pending.doctorId === null) {
      if (availableDays.some((day) => day.date === pending.date)) {
        dispatch({ type: "selectDate", date: pending.date });
        if (
          pending.time === null ||
          resolvePreselectedSlot(availableDays, pending).time
        )
          return;
      }
      notifyError(new ApiError(409, { code: "MSG-30" }));
      return;
    }
    // Link trên trang bác sĩ mang lựa chọn cụ thể của bệnh nhân.
    const doctor = doctors.find((item) => item.id === pending.doctorId);
    if (!doctor) {
      notifyError(new ApiError(404, { code: "MSG-24" }));
      return;
    }
    const doctorDays = daysForDoctor(availableDays, doctor.id);
    const { time } = resolvePreselectedSlot(doctorDays, pending);
    const day = preferredOpenDay(doctorDays, pending.date);
    dispatch({ type: "selectDoctor", doctor });
    if (day) dispatch({ type: "selectDate", date: day.date });
    if (time) {
      dispatch({ type: "selectTime", startAt: time.startAt });
    } else notifyError(new ApiError(409, { code: "MSG-30" }));
  }, [availableDays, doctors, state.serviceId]);

  /** A user's own selection cancels a waiting preselect; changing the patient keeps it for later. */
  function dispatchUserAction(action: BookingSelectionAction) {
    if (
      action.type === "selectDate" &&
      !days?.some((day) => day.date === action.date)
    )
      return;
    if (
      action.type === "selectTime" &&
      !dayTimes.some(
        (time) =>
          time.startAt === action.startAt,
      )
    )
      return;
    if (action.type !== "selectPatient") pendingSlotRef.current = null;
    dispatch(action);
    if (action.type === "selectDoctor" && action.doctor && availableDays) {
      const doctorDays = daysForDoctor(availableDays, action.doctor.id);
      const date = preferredOpenDay(doctorDays, state.date)?.date ?? null;
      if (date !== state.date)
        dispatch(
          date
            ? { type: "selectDate", date }
            : { type: "reopen", step: "date" },
        );
    }
  }

  /** MSG-29 khi lấy giờ trống: dịch vụ hoặc người khám không đặt được, bỏ chọn dịch vụ. */
  function handleTimesError(error: unknown) {
    if (isApiError(error) && error.code === "MSG-29") {
      notifyError(error);
      // The service was dropped: do not re-apply the waiting slot, which would repeat the error.
      pendingSlotRef.current = null;
      dispatch({ type: "reopen", step: "service" });
      setWizardStep("schedule");
    }
  }

  async function handleSubmit() {
    if (
      !ready ||
      submitting ||
      !patientId ||
      !selection.serviceId ||
      !timeAtStart ||
      !bookingDoctor ||
      !purpose.trim()
    )
      return;
    setSubmitting(true);
    try {
      // Giờ còn trống khi tải có thể đã qua nếu bệnh nhân để màn xác nhận mở.
      if (Date.parse(timeAtStart.startAt) < Date.now())
        throw new ApiError(409, { code: "MSG-30" });
      // Đặt lịch mới: bỏ khóa idempotency PayOS còn sót để lần thanh toán này không dính attempt cũ.
      clearPayOsIdempotencyKeys();
      const appointment = await createLiveAppointment({
        patientId,
        serviceId: selection.serviceId,
        startAt: timeAtStart.startAt,
        doctorId: bookingDoctor.id,
        shiftId: timeAtStart.shiftId,
        purpose,
        bookedOnline: true,
      });
      if (appointment.examFee.status === "PENDING_PAYMENT" && renderPayment) {
        // Lịch đã xác nhận nhưng còn phí khám: bước 5 cho trả ngay hoặc trả sau.
        setBooked(appointment);
        setWizardStep("payment");
      } else {
        // Dịch vụ miễn phí hoặc không có bước thanh toán: bỏ qua bước 5.
        notifySuccess("MSG-26");
        onBooked(appointment);
      }
    } catch (error) {
      notifyError(error);
      const outcome = bookingSubmitOutcome(error);
      if (outcome === "slotTaken") {
        dispatch({ type: "reopen", step: "time" });
        setWizardStep("schedule");
        times.reload();
      } else if (outcome === "doctorUnavailable") {
        dispatch({ type: "selectDoctor", doctor: null });
        setWizardStep("schedule");
        times.reload();
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (patients.length === 0)
    return (
      <p role="status" className="text-base text-muted-foreground">
        Chưa có hồ sơ bệnh nhân để đặt lịch. Hãy thêm hồ sơ trước.
      </p>
    );

  return (
    <div inert={submitting || undefined}>
      <BookingWizard
        step={wizardStep}
        onStepChange={setWizardStep}
        steps={steps}
        selection={selection}
        dispatch={dispatchUserAction}
        patients={patients}
        selectedPatient={selectedPatient}
        services={services.services}
        servicesLoading={services.loading}
        servicesFailed={services.failed}
        onRetryServices={services.reload}
        service={service}
        days={days}
        timesLoading={times.loading}
        timesFailed={times.failed}
        onRetryTimes={times.reload}
        dayTimes={dayTimes}
        doctors={selectableDoctors}
        loadDoctorProfiles={props.loadDoctorProfiles}
        doctorName={selectedDoctor?.fullName ?? null}
        ready={ready && purpose.trim().length > 0}
        purpose={purpose}
        onPurposeChange={setPurpose}
        submitting={submitting}
        onSubmit={() => void handleSubmit()}
        paymentSlot={
          booked && renderPayment ? (
            <PaymentOfferStep
              appointment={booked}
              onFinish={({ paid }) => {
                notifySuccess("MSG-26");
                // Kết quả hiển thị đúng trạng thái sau bước thanh toán: trả xong thì phí đã thu.
                onBooked(
                  paid
                    ? {
                        ...booked,
                        examFee: { ...booked.examFee, status: "PAID" },
                      }
                    : booked,
                );
              }}
              onLater={() => {
                notifySuccess("MSG-26");
                onBooked(booked);
              }}
              renderPayment={renderPayment}
            />
          ) : null
        }
      />
    </div>
  );
}
