"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { isApiError } from "@/lib/api/apiError";
import { listReceptionExamQueue } from "@/lib/api/examQueueApi";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/admin/StatusBadge";
import {
  EXAM_QUEUE_STATUS_LABELS,
  EXAM_QUEUE_STATUS_TONE,
} from "@/lib/domain/clinicVisit";
import { messageFromError } from "@/lib/messages/appMessages";
import {
  createReceptionWalkIn,
  listExaminationServices,
  type ExaminationService,
  type ReceptionWalkIn,
} from "../api/receptionWalkInLiveApi";
import {
  getStaffAppointmentAvailability,
  type ReceptionAvailabilitySlot,
} from "../api/receptionLiveApi";
import {
  checkInErrorText,
  queuedFeedbackText,
} from "../schema/receptionMessages";
import { money, SelectField } from "./ReceptionUi";
import { WalkInFeeStep } from "./WalkInFeeStep";
import { PaymentReceiptDialog } from "./PaymentReceiptDialog";

/**
 * Tạo lượt walk-in trên một slot còn trống thuộc ca đã công bố. Slot được giữ trong cùng giao dịch
 * với visit để không thể bị đặt đồng thời qua luồng online/lễ tân.
 */
export function WalkInVisitForm({
  patientProfileId,
  priorAppointmentId,
}: {
  patientProfileId: string;
  priorAppointmentId?: string;
}) {
  const [services, setServices] = useState<ExaminationService[]>([]);
  const [slots, setSlots] = useState<ReceptionAvailabilitySlot[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availabilityReload, setAvailabilityReload] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [doctorId, setDoctorId] = useState("");
  const [shiftId, setShiftId] = useState("");
  const [slotKey, setSlotKey] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feeDue, setFeeDue] = useState<{
    visitId: string;
    serviceId: string;
  } | null>(null);
  const [unpaidVisit, setUnpaidVisit] = useState(false);
  const [receiptId, setReceiptId] = useState<string | null>(null);
  // Khoá idempotency giữ nguyên khi thử lại cùng lựa chọn sau lỗi mạng; đổi lựa chọn thì tạo khoá mới.
  const keyRef = useRef<{ fingerprint: string; key: string } | null>(null);

  useEffect(() => {
    let active = true;
    listExaminationServices()
      .then((serviceList) => {
        if (!active) return;
        setServices(serviceList);
        setLoaded(true);
      })
      .catch((cause) => {
        if (!active) return;
        setLoadError(messageFromError(cause));
        setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!serviceId) return;
    let active = true;
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Ho_Chi_Minh",
    }).format(new Date());
    getStaffAppointmentAvailability({ serviceId, from: today, to: today })
      .then(({ slots: available }) => {
        if (!active) return;
        setSlots(available);
        setAvailabilityLoading(false);
        setDoctorId(available[0]?.doctorId ?? "");
        setShiftId("");
        setSlotKey("");
      })
      .catch((cause) => {
        if (active) {
          setAvailabilityLoading(false);
          setError(messageFromError(cause));
        }
      });
    return () => {
      active = false;
    };
  }, [serviceId, availabilityReload]);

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
  const selectedSlot = shiftSlots.find(
    (slot) => slotKey === `${slot.startTime}|${slot.shiftId}`,
  );
  const noDoctorOnShift =
    loaded &&
    serviceId !== "" &&
    !availabilityLoading &&
    !loadError &&
    slots.length === 0;
  const canSubmit =
    !busy &&
    !unpaidVisit &&
    doctorId !== "" &&
    serviceId !== "" &&
    selectedSlot !== undefined;

  async function submit() {
    if (!canSubmit) return;
    setBusy(true);
    setError("");
    const fingerprint = [
      patientProfileId,
      priorAppointmentId ?? "",
      doctorId,
      serviceId,
      selectedSlot?.shiftId ?? "",
      selectedSlot?.startTime ?? "",
    ].join("|");
    const key =
      keyRef.current?.fingerprint === fingerprint
        ? keyRef.current.key
        : crypto.randomUUID();
    keyRef.current = { fingerprint, key };
    try {
      const visit: ReceptionWalkIn = await createReceptionWalkIn({
        patientProfileId,
        priorAppointmentId,
        doctorProfileId: doctorId,
        shiftId: selectedSlot!.shiftId,
        startTime: selectedSlot!.startTime,
        serviceId,
        idempotencyKey: key,
      });
      keyRef.current = null;
      setSlotKey("");
      setSlots([]);
      setAvailabilityLoading(true);
      setAvailabilityReload((value) => value + 1);
      if (visit.examStatus === "WAITING") {
        toast.success(queuedFeedbackText(visit.queueNumber, visit.roomLabel));
      } else {
        setUnpaidVisit(true);
        setFeeDue({ visitId: visit.visitId, serviceId });
      }
    } catch (cause) {
      if (isApiError(cause) && cause.errorCode === "PATIENT_HAS_OPEN_VISIT") {
        try {
          const queue = await listReceptionExamQueue();
          const existing = queue.items.find(
            (item) =>
              item.patientProfileId === patientProfileId &&
              item.source === "WALK_IN" &&
              item.examStatus === "PENDING_PAYMENT",
          );
          if (existing?.serviceId) {
            setUnpaidVisit(true);
            setFeeDue({
              visitId: existing.visitId,
              serviceId: existing.serviceId,
            });
            return;
          }
        } catch {
          // Keep the original conflict if the existing visit cannot be loaded.
        }
      }
      setError(checkInErrorText(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-sm font-medium text-muted-foreground">
        Tiếp nhận trực tiếp (walk-in)
      </p>
      {loadError && (
        <p role="alert" className="text-sm text-destructive">
          {loadError}
        </p>
      )}
      {noDoctorOnShift && (
        <p role="alert" className="text-sm text-destructive">
          Hôm nay không còn slot trống trong ca đã công bố cho dịch vụ này.
        </p>
      )}
      <SelectField
        label="Dịch vụ khám"
        value={serviceId}
        onChange={(value) => {
          setServiceId(value);
          setAvailabilityLoading(Boolean(value));
          setSlots([]);
          setDoctorId("");
          setShiftId("");
          setSlotKey("");
          setError("");
        }}
        disabled={!loaded || busy}
        options={[
          { value: "", label: "Chọn dịch vụ" },
          ...services.map((service) => ({
            value: service.id,
            label: `${service.name} · ${money(service.price)}`,
          })),
        ]}
      />
      <SelectField
        label="Bác sĩ còn slot hôm nay"
        value={doctorId}
        onChange={(value) => {
          setDoctorId(value);
          setShiftId("");
          setSlotKey("");
        }}
        disabled={
          !loaded ||
          !serviceId ||
          availabilityLoading ||
          noDoctorOnShift ||
          busy
        }
        options={[
          { value: "", label: "Chọn bác sĩ" },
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
        disabled={!loaded || shifts.length === 0 || busy}
        options={[
          { value: "", label: shifts.length ? "Chọn ca" : "Chọn bác sĩ trước" },
          ...shifts.map(([id, slot]) => ({
            value: id,
            label: `Ca ${new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(slot.shiftStartsAt))}–${new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(slot.shiftEndsAt))}`,
          })),
        ]}
      />
      <SelectField
        label="Slot trống"
        value={slotKey}
        onChange={setSlotKey}
        disabled={!loaded || shiftSlots.length === 0 || busy}
        options={[
          {
            value: "",
            label: shiftSlots.length ? "Chọn giờ khám" : "Chọn ca trước",
          },
          ...shiftSlots.map((slot) => ({
            value: `${slot.startTime}|${slot.shiftId}`,
            label: new Intl.DateTimeFormat("vi-VN", {
              timeZone: "Asia/Ho_Chi_Minh",
              hour: "2-digit",
              minute: "2-digit",
              hour12: false,
            }).format(new Date(slot.startTime)),
          })),
        ]}
      />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div>
        <Button
          type="button"
          variant="outline"
          disabled={!canSubmit}
          onClick={() => void submit()}
        >
          {busy ? "Đang tạo lượt khám..." : "Tạo lượt khám trực tiếp"}
        </Button>
      </div>
      {unpaidVisit && (
        <p className="text-sm">
          Lượt khám đang{" "}
          <StatusBadge tone={EXAM_QUEUE_STATUS_TONE.PENDING_PAYMENT}>
            {EXAM_QUEUE_STATUS_LABELS.PENDING_PAYMENT}
          </StatusBadge>
          . Thu phí tiếp trong mục Hàng chờ khám.
        </p>
      )}
      {feeDue && (
        <WalkInFeeStep
          visitId={feeDue.visitId}
          serviceId={feeDue.serviceId}
          onClose={() => setFeeDue(null)}
          onReceipt={setReceiptId}
          onQueued={() => {
            setFeeDue(null);
            setUnpaidVisit(false);
          }}
        />
      )}
      {receiptId && (
        <PaymentReceiptDialog
          paymentId={receiptId}
          onClose={() => setReceiptId(null)}
        />
      )}
    </div>
  );
}
