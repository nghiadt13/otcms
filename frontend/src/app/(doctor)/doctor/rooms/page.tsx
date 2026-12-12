import type { Metadata } from "next";
import { StaffRoomsScreen } from "@/components/rooms/StaffRoomsScreen";

const title = "Danh sách phòng";

export const metadata: Metadata = { title };

export default function DoctorRoomsPage() {
  return <StaffRoomsScreen title={title} variant="doctor" />;
}
