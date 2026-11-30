/** Effective appointment status shared by patient, reception and doctor screens. */
export function effectiveAppointmentStatus(
  status: string,
  startTime: string,
  examFeePaid: boolean | null | undefined,
  now = Date.now(),
): string {
  if (
    status === "CONFIRMED" &&
    examFeePaid !== true &&
    Date.parse(startTime) <= now
  ) {
    return "CANCELLED";
  }
  return status;
}
