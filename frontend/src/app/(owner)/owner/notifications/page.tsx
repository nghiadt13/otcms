import type { Metadata } from "next";
import { OwnerNotificationsClient } from "./OwnerNotificationsClient";

export const metadata: Metadata = { title: "Hộp thư thông báo" };

export default function OwnerNotificationsPage() {
  return <OwnerNotificationsClient />;
}
