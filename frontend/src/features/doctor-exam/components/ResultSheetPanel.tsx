"use client";

import { CalendarClock, FilePenLine, FileText } from "lucide-react";
import { useState } from "react";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchBlob } from "@/lib/api/client";
import { formatDateTime } from "@/lib/format/formatDate";
import { cn } from "@/lib/utils";
import { regenerateResultSheet } from "../api/doctorExamLiveResultSheets";
import { useAsyncAction } from "../hooks/useAsyncAction";
import { useResultSheets } from "../hooks/useDoctorData";
import { notifyDoctorError } from "../schema/doctorErrors";
import { AmendResultDialog } from "./AmendResultDialog";
import { DoctorLoadState } from "./DoctorLoadState";

export function ResultSheetPanel({ visitId }: { visitId: string }) {
  const sheets = useResultSheets(visitId);
  const { pending, run } = useAsyncAction();
  const [opening, setOpening] = useState(false);
  const [amending, setAmending] = useState(false);
  const currentSheet = sheets.data?.find((sheet) => sheet.status === "CURRENT");

  async function openPdf(documentId: string) {
    const viewer = window.open("about:blank", "_blank");
    if (!viewer) {
      notifyDoctorError(new Error());
      return;
    }
    viewer.opener = null;
    setOpening(true);
    try {
      const { blob } = await fetchBlob(
        `/api/v1/medical-documents/${encodeURIComponent(documentId)}/content`,
      );
      const url = URL.createObjectURL(blob);
      viewer.location.href = url;
      window.setTimeout(() => URL.revokeObjectURL(url), 5 * 60 * 1000);
    } catch (error) {
      viewer.close();
      notifyDoctorError(error);
    } finally {
      setOpening(false);
    }
  }

  async function regenerate() {
    const done = await run(async () => {
      await regenerateResultSheet(visitId);
      return true;
    });
    if (done) sheets.refresh();
  }

  return (
    <section
      aria-labelledby="sheet-title"
      className="@container min-w-0 space-y-4 rounded-xl border bg-card p-4"
    >
      <h2
        id="sheet-title"
        className="flex items-center gap-2 text-lg font-semibold"
      >
        <FileText aria-hidden className="size-5 shrink-0 text-primary" />
        Phiếu kết quả khám
      </h2>
      {sheets.loading ? (
        <Skeleton className="h-16 w-full" />
      ) : sheets.error ? (
        <DoctorLoadState
          loading={false}
          error={sheets.error}
          retry={sheets.refresh}
        />
      ) : !sheets.data || sheets.data.length === 0 ? (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Chưa có phiếu kết quả.
          </p>
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => void regenerate()}
          >
            {pending ? "Đang sinh phiếu..." : "Sinh lại phiếu"}
          </Button>
        </div>
      ) : (
        <ul className="space-y-3">
          {sheets.data.map((sheet) => (
            <li
              key={sheet.documentId ?? sheet.version}
              className={cn(
                "grid min-w-0 gap-3 rounded-lg border p-3 @2xl:grid-cols-[minmax(0,1fr)_auto] @2xl:items-center",
                sheet.status === "CURRENT" && "border-primary/25 bg-primary/5",
              )}
            >
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold tabular-nums">
                    Phiên bản {sheet.version}
                  </p>
                  <StatusBadge
                    tone={sheet.status === "CURRENT" ? "success" : "neutral"}
                  >
                    {sheet.status === "CURRENT" ? "Hiện hành" : "Đã thay thế"}
                  </StatusBadge>
                </div>
                {sheet.issuedAt ? (
                  <p className="flex items-start gap-2 text-sm text-muted-foreground">
                    <CalendarClock
                      aria-hidden
                      className="mt-0.5 size-4 shrink-0 text-primary"
                    />
                    <span>
                      Phát hành{" "}
                      <time
                        dateTime={sheet.issuedAt}
                        className="font-medium text-foreground tabular-nums"
                      >
                        {formatDateTime(sheet.issuedAt)}
                      </time>
                    </span>
                  </p>
                ) : null}
              </div>
              {sheet.status === "CURRENT" ? (
                <div className="flex flex-wrap items-center gap-2 border-t border-primary/15 pt-3 @2xl:justify-end @2xl:border-0 @2xl:pt-0">
                  {sheet.documentId && sheet.issuedAt ? (
                    <Button
                      type="button"
                      className="h-10"
                      disabled={opening}
                      onClick={() => void openPdf(sheet.documentId!)}
                    >
                      <FileText aria-hidden />
                      {opening ? "Đang mở..." : "Xem phiếu kết quả"}
                    </Button>
                  ) : null}
                  {sheet === currentSheet ? (
                    <Button
                      type="button"
                      variant="outline"
                      className="h-10 text-primary"
                      onClick={() => setAmending(true)}
                    >
                      <FilePenLine aria-hidden />
                      Sửa kết quả
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <AmendResultDialog
        visitId={visitId}
        open={amending}
        onClose={() => setAmending(false)}
        onAmended={sheets.refresh}
      />
    </section>
  );
}
