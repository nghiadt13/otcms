import { redirect } from "next/navigation";
import { doctorVisitHref } from "@/lib/routes/doctorRoutes";

export default async function LegacySectionPage({
  params,
}: {
  params: Promise<{ visitId: string }>;
}) {
  const { visitId } = await params;
  redirect(doctorVisitHref(visitId, "paraclinical"));
}
