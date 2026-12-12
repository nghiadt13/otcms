import { DoctorImagingViewerBridge } from "@/features/doctor-shell/components/DoctorImagingViewerBridge";
import { VisitPatientHeader } from "@/features/doctor-exam/components/VisitPatientHeader";
import {
  VisitWorkspaceContent,
  VisitWorkspaceProvider,
} from "@/features/doctor-exam/components/VisitWorkspaceProvider";

// Chia sẻ ngữ cảnh và thông tin bệnh nhân (BR-13). Từng trang quyết định nội dung theo trạng thái lượt.
export default async function DoctorVisitLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ visitId: string }>;
}) {
  const { visitId } = await params;
  return (
    <DoctorImagingViewerBridge>
      <VisitWorkspaceProvider visitId={visitId}>
        <VisitPatientHeader />
        <VisitWorkspaceContent>{children}</VisitWorkspaceContent>
      </VisitWorkspaceProvider>
    </DoctorImagingViewerBridge>
  );
}
