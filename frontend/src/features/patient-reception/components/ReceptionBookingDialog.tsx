"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { formatAppMessage, messageFromError } from "@/lib/messages/appMessages";
import {
  createReceptionAppointment,
  getStaffAppointmentAvailability,
  type ReceptionAvailabilitySlot,
  type ReceptionPatient,
} from "../api/receptionLiveApi";
import {
  listExaminationServices,
  type ExaminationService,
} from "../api/receptionWalkInLiveApi";
import { ReceptionPatientPicker } from "./ReceptionPatientPicker";
import {
  clinicLocal,
  dateText,
  FormModal,
  money,
  SelectField,
  TextField,
} from "./ReceptionUi";

const slotValue = (slot: ReceptionAvailabilitySlot) =>
  `${slot.startTime}|${slot.doctorId}|${slot.shiftId}`;

/** Lý do khám tối đa 1000 ký tự, như đặt lịch của bệnh nhân (BE cho 1002). */
const PURPOSE_MAX_LENGTH = 1000;

const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(
    new Date(),
  );

/**
 * Lễ tân đặt lịch khám hộ: chọn bệnh nhân, dịch vụ khám, ngày, rồi một khung giờ còn trống. Mỗi khung
 * giờ đi kèm bác sĩ có ca, nên chọn khung giờ là chọn luôn bác sĩ.
 */
export function ReceptionBookingDialog({
  onBooked,
  onClose,
}: {
  onBooked: () => void;
  onClose: () => void;
}) {
  const [patient, setPatient] = useState<ReceptionPatient | null>(null);
  const [services, setServices] = useState<ExaminationService[]>([]);
  const [serviceId, setServiceId] = useState("");
  const [date, setDate] = useState(today);
  const [slots, setSlots] = useState<ReceptionAvailabilitySlot[]>([]);
  const [doctorId, setDoctorId] = useState("");
  const [shiftId, setShiftId] = useState("");
  const [slotKey, setSlotKey] = useState("");
  const [purpose, setPurpose] = useState("");
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    listExaminationServices()
      .then((list) => {
        if (active) setServices(list);
      })
      .catch((cause) => {
        if (active) setLoadError(messageFromError(cause));
      });
    return () => {
      active = false;
    };
  }, []);

  // Ngày quá khứ (gõ tay, bỏ qua thuộc tính min của ô ngày) không gọi API và báo lỗi dưới ô.
  const pastDate = date !== "" && date < today();

  useEffect(() => {
    if (!serviceId || !date || date < today()) return;
    let active = true;
    getStaffAppointmentAvailability({ serviceId, from: date, to: date })
      .then((result) => {
        if (active) {
          setSlots(result.slots);
          setDoctorId(result.slots[0]?.doctorId ?? "");
          setShiftId("");
          setSlotKey("");
        }
      })
      .catch((cause) => {
        if (active) setError(messageFromError(cause));
      });
    return () => {
      active = false;
    };
  }, [serviceId, date]);

  const selectedService = services.find((service) => service.id === serviceId);
  const selectedSlot = slots.find((slot) => slotValue(slot) === slotKey);
  const doctors = [
    ...new Map(
      slots.map((slot) => [slot.doctorId, slot.doctorDisplayName]),
    ).entries(),
  ];
  const doctorSlots = slots.filter((slot) => slot.doctorId === doctorId);
  const shifts = [
    ...new Map(doctorSlots.map((slot) => [slot.shiftId, slot])).entries(),
  ];
  const shiftSlots = doctorSlots.filter((slot) => slot.shiftId === shiftId);
  const canSubmit =
    !busy &&
    !pastDate &&
    patient !== null &&
    selectedService !== undefined &&
    selectedSlot !== undefined;

  // Đổi dịch vụ hoặc ngày thì khung giờ cũ không còn hợp lệ.
  function resetSlots() {
    setSlotKey("");
    setDoctorId("");
    setShiftId("");
    setSlots([]);
  }

  async function submit() {
    if (!canSubmit || !patient || !selectedService || !selectedSlot) return;
    setBusy(true);
    setError("");
    try {
      await createReceptionAppointment({
        patientProfileId: patient.patientProfileId,
        serviceId: selectedService.id,
        doctorId: selectedSlot.doctorId,
        shiftId: selectedSlot.shiftId,
        startTime: selectedSlot.startTime,
        purpose: purpose.trim() || selectedService.name,
      });
      toast.success(formatAppMessage("MSG-26"));
      onBooked();
    } catch (cause) {
      setError(messageFromError(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormModal
      title="Đặt lịch hộ bệnh nhân"
      description="Chọn bệnh nhân, dịch vụ khám và một khung giờ còn trống. Bác sĩ đi kèm khung giờ."
      onClose={onClose}
      busy={busy}
      wide
    >
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <ReceptionPatientPicker
          onPick={(picked) => {
            setPatient(picked);
            setError("");
          }}
          onTyping={() => setPatient(null)}
        />
        {patient && (
          <p className="text-sm">
            Đã chọn: {patient.fullName} · {dateText(patient.dateOfBirth)}
          </p>
        )}
        <SelectField
          label="Dịch vụ khám"
          value={serviceId}
          onChange={(value) => {
            setServiceId(value);
            resetSlots();
          }}
          disabled={busy}
          options={[
            { value: "", label: "Chọn dịch vụ" },
            ...services.map((service) => ({
              value: service.id,
              label: `${service.name} · ${money(service.price)}`,
            })),
          ]}
        />
        <TextField
          label="Ngày khám"
          type="date"
          value={date}
          min={today()}
          error={pastDate ? "Chọn ngày từ hôm nay." : undefined}
          onChange={(value) => {
            setDate(value);
            resetSlots();
          }}
          disabled={busy}
        />
        <SelectField
          label="Bác sĩ"
          value={doctorId}
          onChange={(value) => {
            setDoctorId(value);
            setShiftId("");
            setSlotKey("");
          }}
          disabled={busy || doctors.length === 0}
          options={[
            {
              value: "",
              label: doctors.length ? "Chọn bác sĩ" : "Chưa có bác sĩ trống",
            },
            ...doctors.map(([id, name]) => ({ value: id, label: name })),
          ]}
        />
        <SelectField
          label="Ca đã công bố"
          value={shiftId}
          onChange={(value) => {
            setShiftId(value);
            setSlotKey("");
          }}
          disabled={busy || shifts.length === 0}
          options={[
            {
              value: "",
              label: shifts.length ? "Chọn ca" : "Không có ca đã công bố",
            },
            ...shifts.map(([id, slot]) => ({
              value: id,
              label: `Ca ${clinicLocal(slot.shiftStartsAt).slice(11, 16)}–${clinicLocal(slot.shiftEndsAt).slice(11, 16)}`,
            })),
          ]}
        />
        <SelectField
          label="Khung giờ còn trống"
          value={slotKey}
          onChange={setSlotKey}
          disabled={busy || shiftSlots.length === 0}
          options={[
            {
              value: "",
              label:
                shiftSlots.length === 0
                  ? "Ca này chưa có giờ trống"
                  : "Chọn giờ",
            },
            ...shiftSlots.map((slot) => ({
              value: slotValue(slot),
              label: `${clinicLocal(slot.startTime).slice(11, 16)} · ${slot.doctorDisplayName}`,
            })),
          ]}
        />
        <TextField
          label="Lý do khám (không bắt buộc)"
          value={purpose}
          maxLength={PURPOSE_MAX_LENGTH}
          hint={`${purpose.length}/${PURPOSE_MAX_LENGTH}`}
          onChange={setPurpose}
          disabled={busy}
        />
        {loadError && (
          <p role="alert" className="text-sm text-destructive">
            {loadError}
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={onClose}
          >
            Đóng
          </Button>
          <Button type="submit" disabled={!canSubmit}>
            {busy ? "Đang đặt lịch..." : "Đặt lịch khám"}
          </Button>
        </div>
      </form>
    </FormModal>
  );
}
