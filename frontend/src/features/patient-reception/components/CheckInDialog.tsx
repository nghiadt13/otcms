"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { formatAppMessage, messageFromError } from "@/lib/messages/appMessages";
import {
  getReceptionVerificationProfile,
  getReceptionReturnCandidate,
  listReceptionAppointments,
  listReceptionArrivals,
  returnReceptionVisit,
  type ReceptionAppointment,
  type ReceptionArrival,
  type ReceptionCheckIn,
  type ReceptionPatient,
  type ReceptionReturnCandidate,
} from "../api/receptionLiveApi";
import { queuedFeedbackText } from "../schema/receptionMessages";
import { formatReceptionDisplayCode } from "../format/receptionDisplayCode";
import { CheckInAppointmentRow } from "./CheckInAppointmentRow";
import { ReceptionPatientPicker } from "./ReceptionPatientPicker";
import { dateText, FormModal, timeText } from "./ReceptionUi";
import { WalkInVisitForm } from "./WalkInVisitForm";

type VerifiedPatient = {
  patientProfileId: string;
  fullName: string;
  dateOfBirth: string;
};

/**
 * Hộp thoại tiếp nhận: tìm và xác minh hồ sơ, check-in lịch hẹn trong ngày (thu phí trước nếu cần),
 * hoặc tạo lượt walk-in. `patientId`/`appointmentId` khi mở từ danh sách lịch hẹn.
 */
export function CheckInDialog({
  patientId: initialPatient,
  appointmentId: initialAppointment,
  patientCode: initialPatientCode,
  initialSearch,
  notice,
  inline = false,
  onClose,
  onUpdated,
}: {
  patientId?: string;
  appointmentId?: string;
  patientCode?: string | null;
  initialSearch?: string;
  notice?: string;
  inline?: boolean;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const [patientId, setPatientId] = useState(initialPatient ?? "");
  const [selected, setSelected] = useState<ReceptionPatient | null>(null);
  const [appointments, setAppointments] = useState<ReceptionAppointment[]>([]);
  const [appointmentsPatientId, setAppointmentsPatientId] = useState("");
  const [arrivals, setArrivals] = useState<ReceptionArrival[]>([]);
  const [verified, setVerified] = useState<VerifiedPatient | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [error, setError] = useState("");
  const [result, setResult] = useState("");
  const [candidate, setCandidate] = useState<ReceptionReturnCandidate | null>(
    null,
  );
  const [returning, setReturning] = useState(false);
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date());

  useEffect(() => {
    if (!verified) return;
    const controller = new AbortController();
    void getReceptionReturnCandidate(
      verified.patientProfileId,
      controller.signal,
    )
      .then((value) => {
        if (!controller.signal.aborted) setCandidate(value ?? null);
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setError(messageFromError(cause));
      });
    return () => controller.abort();
  }, [verified]);

  useEffect(() => {
    if (!patientId) return;
    const controller = new AbortController();
    void listReceptionAppointments(
      { from: today, to: today, patientProfileId: patientId },
      controller.signal,
    )
      .then((page) => {
        setAppointments(
          page.items.filter((item) =>
            ["CONFIRMED", "NO_SHOW"].includes(item.status),
          ),
        );
        setAppointmentsPatientId(patientId);
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setError(messageFromError(cause));
      });
    return () => controller.abort();
  }, [patientId, today, reloadKey]);

  useEffect(() => {
    const controller = new AbortController();
    void listReceptionArrivals({ date: today }, controller.signal)
      .then((worklist) => setArrivals(worklist.items))
      .catch((cause) => {
        if (!controller.signal.aborted) setError(messageFromError(cause));
      });
    return () => controller.abort();
  }, [today]);

  async function verifyIdentity() {
    if (!patientId || verifying) return;
    setVerifying(true);
    setError("");
    try {
      setVerified(await getReceptionVerificationProfile(patientId));
    } catch (cause) {
      setError(messageFromError(cause));
    } finally {
      setVerifying(false);
    }
  }

  function pickPatient(patient: ReceptionPatient) {
    setSelected(patient);
    setPatientId(patient.patientProfileId);
    setVerified(null);
    setCandidate(null);
    setError("");
  }

  function resetPatient() {
    setSelected(null);
    setPatientId("");
    setVerified(null);
    setCandidate(null);
  }

  async function returnVisit() {
    if (!candidate || returning) return;
    setReturning(true);
    setError("");
    try {
      await returnReceptionVisit(candidate.visitId);
      toast.success(formatAppMessage("MSG-43"));
      setCandidate(null);
      onUpdated();
      onClose();
    } catch (cause) {
      setError(messageFromError(cause));
    } finally {
      setReturning(false);
    }
  }

  function handleCheckedIn(appointmentId: string, checkIn: ReceptionCheckIn) {
    toast.success(queuedFeedbackText(checkIn.queueNumber, checkIn.roomLabel));
    setResult(`Bác sĩ phụ trách: ${checkIn.doctorName}.`);
    setAppointments((items) =>
      items.filter((item) => item.id !== appointmentId),
    );
    onUpdated();
  }

  function handleArrivalRecorded(arrival: ReceptionArrival) {
    setArrivals((items) => [
      ...items.filter((item) => item.appointmentId !== arrival.appointmentId),
      arrival,
    ]);
  }

  const visibleAppointments = appointments.filter(
    (appointment) =>
      !initialAppointment || appointment.id === initialAppointment,
  );
  const initialMatchedAppointment = initialAppointment
    ? appointments.find((appointment) => appointment.id === initialAppointment)
    : undefined;
  // Walk-in khi không mở từ một lịch hẹn cụ thể, hoặc khi lịch đó đã chuyển sang không đến.
  const walkInAllowed =
    !initialAppointment ||
    appointments.some(
      (appointment) =>
        appointment.id === initialAppointment &&
        appointment.status === "NO_SHOW",
    );

  const formContent = (
    <form className="space-y-4" onSubmit={(event) => event.preventDefault()}>
      {(initialAppointment || initialPatient) && (
        <div className="space-y-1 rounded-md border bg-muted/40 p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {initialAppointment ? (
              <p className="font-medium">
                Lịch hẹn: {formatReceptionDisplayCode("AP", initialAppointment)}
              </p>
            ) : null}
            {initialPatient ? (
              <p className="text-xs text-muted-foreground">
                Mã hồ sơ:{" "}
                {formatReceptionDisplayCode(
                  "BN",
                  initialPatientCode ?? initialMatchedAppointment?.patientCode,
                )}
              </p>
            ) : null}
          </div>
          {initialMatchedAppointment ? (
            <p className="text-muted-foreground">
              {initialMatchedAppointment.patientName} ·{" "}
              {initialMatchedAppointment.serviceName} ·{" "}
              {timeText(initialMatchedAppointment.startTime)}
            </p>
          ) : null}
        </div>
      )}
      {notice && (
        <p className="rounded-lg border border-primary/25 bg-primary/5 px-3 py-2 text-sm text-foreground">
          {notice}
        </p>
      )}
      {!initialPatient && (
        <ReceptionPatientPicker
          initialQuery={initialSearch}
          onPick={pickPatient}
          onTyping={resetPatient}
        />
      )}
      {selected && (
        <p className="text-sm">
          Đã chọn: {selected.fullName} · {dateText(selected.dateOfBirth)}
        </p>
      )}
      {verified && (
        <>
          <div className="flex items-center gap-2 rounded-md border bg-muted/50 p-3 text-sm">
            <CheckCircle2
              className="size-4 shrink-0 text-primary"
              aria-hidden="true"
            />
            <p>
              <span className="font-medium">Bước 1 · Đã xác minh hồ sơ:</span>{" "}
              {verified.fullName} · {dateText(verified.dateOfBirth)}.
            </p>
          </div>
          {candidate && (
            <section className="space-y-2 rounded-md border p-3 text-sm">
              <h2 className="font-semibold">Lượt khám đang chờ kết luận</h2>
              <p>
                Bác sĩ: {candidate.doctorName} · Phòng: {candidate.roomLabel}
              </p>
              <p>Hạn quay lại: {dateText(candidate.returnDeadline)}</p>
              <Button
                type="button"
                variant="outline"
                disabled={returning}
                onClick={() => void returnVisit()}
              >
                {returning ? "Đang tiếp nhận…" : "Quay lại lượt khám"}
              </Button>
            </section>
          )}
          {appointmentsPatientId === verified.patientProfileId &&
            visibleAppointments.map((appointment) => (
              <CheckInAppointmentRow
                key={appointment.id}
                appointment={appointment}
                arrival={arrivals.find(
                  (arrival) => arrival.appointmentId === appointment.id,
                )}
                verifiedPatientProfileId={verified.patientProfileId}
                onCheckedIn={(checkIn) =>
                  handleCheckedIn(appointment.id, checkIn)
                }
                onArrivalRecorded={handleArrivalRecorded}
                onFeePaid={() => setReloadKey((value) => value + 1)}
              />
            ))}
          {walkInAllowed && (
            <WalkInVisitForm
              key={verified.patientProfileId}
              patientProfileId={verified.patientProfileId}
              priorAppointmentId={initialAppointment}
              onCompleted={() => onUpdated()}
            />
          )}
        </>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {result && (
        <p role="status" className="text-sm">
          {result}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose}>
          {inline ? "Quay lại danh sách" : "Đóng"}
        </Button>
        {!verified && (
          <Button
            type="button"
            disabled={!patientId || verifying}
            onClick={() => void verifyIdentity()}
          >
            {verifying ? "Đang xác minh…" : "Xác minh hồ sơ bệnh nhân"}
          </Button>
        )}
      </div>
    </form>
  );

  if (inline) {
    return (
      <div className="w-full">
        <PageHeader
          title="Tiếp nhận bệnh nhân"
          actions={
            <Button type="button" variant="outline" onClick={onClose}>
              <ArrowLeft className="mr-2 size-4" aria-hidden="true" />
              Quay lại danh sách
            </Button>
          }
        />
        <form
          className="grid gap-6 lg:grid-cols-[minmax(19rem,24rem)_minmax(0,1fr)] lg:items-start"
          onSubmit={(event) => event.preventDefault()}
        >
          <section className="space-y-4 rounded-xl border bg-card p-5">
            <h2 className="text-base font-semibold">
              Bước 1 · Hồ sơ & đối chiếu
            </h2>
            {(initialAppointment || initialPatient) && (
              <div className="space-y-1.5 rounded-lg border bg-muted/40 p-3.5 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {initialAppointment ? (
                    <p className="font-medium">
                      Lịch hẹn:{" "}
                      {formatReceptionDisplayCode("AP", initialAppointment)}
                    </p>
                  ) : null}
                  {initialPatient ? (
                    <p className="text-xs text-muted-foreground">
                      Mã hồ sơ:{" "}
                      {formatReceptionDisplayCode(
                        "BN",
                        initialPatientCode ??
                          initialMatchedAppointment?.patientCode,
                      )}
                    </p>
                  ) : null}
                </div>
                {initialMatchedAppointment ? (
                  <p className="text-muted-foreground">
                    {initialMatchedAppointment.patientName} ·{" "}
                    {initialMatchedAppointment.serviceName} ·{" "}
                    {timeText(initialMatchedAppointment.startTime)}
                  </p>
                ) : null}
              </div>
            )}
            {notice && (
              <p className="rounded-lg border border-primary/25 bg-primary/5 px-3 py-2 text-sm text-foreground">
                {notice}
              </p>
            )}
            {!initialPatient && (
              <ReceptionPatientPicker
                initialQuery={initialSearch}
                onPick={pickPatient}
                onTyping={resetPatient}
              />
            )}
            {selected && (
              <p className="text-sm">
                Đã chọn: {selected.fullName} · {dateText(selected.dateOfBirth)}
              </p>
            )}
            {verified ? (
              <div className="flex items-start gap-2 rounded-lg border bg-muted/50 p-3 text-sm">
                <CheckCircle2
                  className="mt-0.5 size-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <p>
                  <span className="font-medium">Đã xác minh hồ sơ:</span>{" "}
                  {verified.fullName} · {dateText(verified.dateOfBirth)}.
                </p>
              </div>
            ) : (
              <Button
                type="button"
                className="w-full"
                disabled={!patientId || verifying}
                onClick={() => void verifyIdentity()}
              >
                {verifying ? "Đang xác minh…" : "Xác minh hồ sơ bệnh nhân"}
              </Button>
            )}
          </section>

          <section className="space-y-4 rounded-xl border bg-card p-5">
            <h2 className="text-base font-semibold">
              Bước 2 & 3 · Thu phí khám và Check-in
            </h2>
            {!verified ? (
              <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                Xác minh hồ sơ bệnh nhân ở cột bên trái để kiểm tra phí khám và
                thực hiện check-in.
              </p>
            ) : (
              <>
                {candidate && (
                  <section className="space-y-2 rounded-md border p-3 text-sm">
                    <h3 className="font-semibold">
                      Lượt khám đang chờ kết luận
                    </h3>
                    <p>
                      Bác sĩ: {candidate.doctorName} · Phòng:{" "}
                      {candidate.roomLabel}
                    </p>
                    <p>Hạn quay lại: {dateText(candidate.returnDeadline)}</p>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={returning}
                      onClick={() => void returnVisit()}
                    >
                      {returning ? "Đang tiếp nhận…" : "Quay lại lượt khám"}
                    </Button>
                  </section>
                )}
                {appointmentsPatientId === verified.patientProfileId &&
                  visibleAppointments.map((appointment) => (
                    <CheckInAppointmentRow
                      key={appointment.id}
                      appointment={appointment}
                      arrival={arrivals.find(
                        (arrival) => arrival.appointmentId === appointment.id,
                      )}
                      verifiedPatientProfileId={verified.patientProfileId}
                      onCheckedIn={(checkIn) =>
                        handleCheckedIn(appointment.id, checkIn)
                      }
                      onArrivalRecorded={handleArrivalRecorded}
                      onFeePaid={() => setReloadKey((value) => value + 1)}
                    />
                  ))}
                {walkInAllowed && (
                  <WalkInVisitForm
                    key={verified.patientProfileId}
                    patientProfileId={verified.patientProfileId}
                    priorAppointmentId={initialAppointment}
                    onCompleted={() => onUpdated()}
                  />
                )}
              </>
            )}
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            {result && (
              <p role="status" className="text-sm">
                {result}
              </p>
            )}
          </section>
        </form>
      </div>
    );
  }

  return (
    <FormModal
      title="Tiếp nhận bệnh nhân"
      description="Thực hiện lần lượt: xác minh hồ sơ, thu phí khám (nếu chưa trả) và check-in lịch hẹn."
      onClose={onClose}
      wide
    >
      {formContent}
    </FormModal>
  );
}
