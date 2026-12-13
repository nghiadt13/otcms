import { Suspense } from "react";
import { PublicWalkInTicketPage } from "@/features/patient-reception/components/PublicWalkInTicketPage";

export default function WalkInPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-md items-center justify-center px-4 py-10 text-sm text-muted-foreground">
          Đang tải trang lấy số thứ tự…
        </main>
      }
    >
      <PublicWalkInTicketPage />
    </Suspense>
  );
}
