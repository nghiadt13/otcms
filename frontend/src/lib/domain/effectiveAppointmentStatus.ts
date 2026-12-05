/** The backend is the source of truth for appointment status. */
export function effectiveAppointmentStatus(
  status: string,
  _startTime: string,
  _examFeePaid: boolean | null | undefined,
  _now = Date.now(),
): string {
  return status;
}
