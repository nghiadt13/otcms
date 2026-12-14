"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { messageFromError } from "@/lib/messages/appMessages";
import {
  searchReceptionPatients,
  type ReceptionPatient,
} from "../api/receptionLiveApi";
import { dateText, TextField, SEARCH_MAX_LENGTH } from "./ReceptionUi";

/** Tìm hồ sơ theo tên hoặc số điện thoại (từ 2 ký tự, chờ 250 ms) rồi chọn một hồ sơ. */
export function ReceptionPatientPicker({
  onPick,
  onTyping,
  selectedPatient,
  onClear,
  initialQuery = "",
}: {
  onPick: (patient: ReceptionPatient) => void;
  /** Gọi mỗi khi người dùng sửa ô tìm: hồ sơ đã chọn trước đó không còn hiệu lực. */
  onTyping: () => void;
  selectedPatient?: ReceptionPatient | null;
  onClear?: () => void;
  initialQuery?: string;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [patients, setPatients] = useState<ReceptionPatient[]>([]);
  const [patientsQuery, setPatientsQuery] = useState("");
  const [searching, setSearching] = useState(initialQuery.trim().length >= 2);
  const [pickedLocally, setPickedLocally] = useState(false);
  const [error, setError] = useState("");

  const hasSelected =
    selectedPatient !== undefined ? selectedPatient !== null : pickedLocally;

  useEffect(() => {
    if (query.trim().length < 2) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      void searchReceptionPatients(query, controller.signal)
        .then((items) => {
          if (controller.signal.aborted) return;
          setPatients(items);
          setPatientsQuery(query);
        })
        .catch((cause) => {
          if (!controller.signal.aborted) setError(messageFromError(cause));
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearching(false);
        });
    }, 250);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [query]);

  function handleClear() {
    setQuery("");
    setPatients([]);
    setPatientsQuery("");
    setSearching(false);
    setPickedLocally(false);
    setError("");
    if (onClear) onClear();
    else onTyping();
  }

  return (
    <div className="space-y-2">
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <TextField
            label="Tên hoặc số điện thoại"
            value={query}
            maxLength={SEARCH_MAX_LENGTH}
            onChange={(value) => {
              setQuery(value);
              setError("");
              setPickedLocally(false);
              if (value.trim().length < 2) {
                setPatients([]);
                setPatientsQuery("");
                setSearching(false);
              } else {
                setSearching(true);
              }
              onTyping();
            }}
          />
        </div>
        {hasSelected ? (
          <Button type="button" variant="outline" onClick={handleClear}>
            Xóa
          </Button>
        ) : null}
      </div>
      {searching && (
        <p role="status" className="text-sm text-muted-foreground">
          Đang tìm...
        </p>
      )}
      {!searching &&
        !error &&
        !hasSelected &&
        query.trim().length >= 2 &&
        patientsQuery === query &&
        patients.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Không tìm thấy bệnh nhân phù hợp
          </p>
        )}
      {!searching &&
        !hasSelected &&
        patientsQuery === query &&
        patients.length > 0 && (
          <div className="max-h-40 space-y-1 overflow-auto rounded-md border bg-card p-2">
            {patients.map((patient) => (
              <button
                key={patient.patientProfileId}
                type="button"
                className="block w-full rounded p-2 text-left text-sm hover:bg-muted"
                onClick={() => {
                  setError("");
                  setSearching(false);
                  setPatients([]);
                  setPatientsQuery("");
                  setPickedLocally(true);
                  onPick(patient);
                }}
              >
                {patient.fullName} · {patient.phoneCanonical} ·{" "}
                {dateText(patient.dateOfBirth)}
              </button>
            ))}
          </div>
        )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
