"use client";

import { PortalPagination } from "@/components/patient/PortalPagination";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useEffect, useState } from "react";
import { formatDate } from "@/lib/format/formatDate";
import { formatAppMessage } from "@/lib/messages/appMessages";
import { listPatientAnnouncements } from "../api/patientAnnouncementApi";
import type { PublicAnnouncement } from "../types/publicAnnouncement";

export function PatientAnnouncements() {
  const [items, setItems] = useState<PublicAnnouncement[]>([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    listPatientAnnouncements({ page, size: 10 }, controller.signal)
      .then((result) => {
        setItems(result.items);
        setTotalPages(result.totalPages);
        setLoading(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setError(true);
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [page, attempt]);
  return (
    <section className="mt-8 space-y-4" aria-labelledby="clinic-announcements">
      <h2 id="clinic-announcements" className="text-xl font-semibold">
        Thông báo phòng khám
      </h2>
      {loading ? (
        <div aria-busy="true" className="space-y-3" role="status">
          <span className="sr-only">Đang tải thông báo</span>
          <Skeleton className="h-16 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
        </div>
      ) : error ? (
        <div
          className="space-y-3 rounded-xl border border-border bg-card p-5 shadow-xs"
          role="alert"
        >
          <p className="text-base text-destructive">
            {formatAppMessage("MSG-04")}
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setLoading(true);
              setError(false);
              setAttempt(attempt + 1);
            }}
          >
            Thử lại
          </Button>
        </div>
      ) : items.length === 0 ? (
        <p className="text-base text-muted-foreground">
          Hiện chưa có thông báo.
        </p>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <li
              key={item.id}
              className="rounded-xl border border-border bg-card p-4 shadow-xs"
            >
              <details>
                <summary className="cursor-pointer font-medium">
                  {item.title} · {formatDate(item.publishedAt)}
                </summary>
                <p className="mt-3 whitespace-pre-line">{item.body}</p>
              </details>
            </li>
          ))}
        </ul>
      )}
      {!loading && !error ? (
        <PortalPagination
          label="Phân trang thông báo chung"
          onPageChange={(next) => {
            setLoading(true);
            setPage(next);
          }}
          page={page}
          totalPages={totalPages}
        />
      ) : null}
    </section>
  );
}
