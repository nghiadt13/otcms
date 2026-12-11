"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Toaster } from "@/components/ui/sonner";
import { ReceptionShell } from "@/features/patient-reception/components/ReceptionShell";
import { getSession } from "@/lib/auth/authSession";
import { formatAppMessage } from "@/lib/messages/appMessages";

function ReceptionAuthGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [state, setState] = useState<"checking" | "ready" | "error">(
    "checking",
  );
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    getSession()
      .then((session) => {
        if (!active) return;
        if (!session) router.replace("/staff-login");
        else if (session.accountType !== "RECEPTIONIST")
          router.replace("/workspace");
        else if (session.mustChangePassword)
          router.replace("/first-login-password");
        else setState("ready");
      })
      .catch(() => {
        if (active) setState("error");
      });
    return () => {
      active = false;
    };
  }, [attempt, router]);

  if (state === "ready") return <>{children}</>;
  if (state === "error")
    return (
      <section className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-16">
        <p role="alert">{formatAppMessage("MSG-04")}</p>
        <Button
          variant="outline"
          onClick={() => {
            setState("checking");
            setAttempt((value) => value + 1);
          }}
        >
          Thử lại
        </Button>
      </section>
    );
  return (
    <div
      className="space-y-4 p-6"
      role="status"
      aria-label="Đang kiểm tra đăng nhập"
    >
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

// Cổng production theo từng màn nằm ở ReceptionScreen (isReceptionSectionAvailable): màn đã nối BE
// mở được không cần NEXT_PUBLIC_RECEPTION_DEMO. Toaster nằm ở đây vì khu lễ tân chưa có Toaster riêng.
export default function ReceptionLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <ReceptionAuthGate>
        <ReceptionShell>{children}</ReceptionShell>
      </ReceptionAuthGate>
      <Toaster richColors={false} position="bottom-right" />
    </>
  );
}
