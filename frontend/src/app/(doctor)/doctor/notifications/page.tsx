import type { Metadata } from "next";
import { DoctorNotificationsClient } from "./DoctorNotificationsClient";

export const metadata: Metadata = { title: "Hộp thư thông báo" };

export default function DoctorNotificationsPage() {
  return <DoctorNotificationsClient />;
}
