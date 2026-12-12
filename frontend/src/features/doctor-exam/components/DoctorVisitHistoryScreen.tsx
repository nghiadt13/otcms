"use client";

import {
  ArrowLeft,
  CalendarClock,
  ChevronRight,
  FileText,
  RotateCcw,
  Search,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  listDoctorVisitHistory,
  type DoctorExamQueueItem,
} from "@/lib/api/examQueueApi";
import {
  formatDate,
  formatDateTime,
  formatTime,
} from "@/lib/format/formatDate";
import { doctorVisitHref } from "@/lib/routes/doctorRoutes";
import { DoctorLoadState } from "./DoctorLoadState";

type HistoryPage = Awaited<ReturnType<typeof listDoctorVisitHistory>>;
type HistoryState =
  { request: string; data: HistoryPage } | { request: string; error: unknown };

export function DoctorVisitHistoryScreen() {
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const [listPage, setListPage] = useState(0);
  const [visitPage, setVisitPage] = useState(0);
  const [patient, setPatient] = useState<DoctorExamQueueItem>();
  const patientProfileId = patient?.patientProfileId;
  const page = patient ? visitPage : listPage;
  const setPage = patient ? setVisitPage : setListPage;
  const term = patient ? "" : search;
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<HistoryState>();
  const request = JSON.stringify([term, page, revision, patientProfileId]);
  const current = result?.request === request ? result : undefined;
  const data = current && "data" in current ? current.data : undefined;

  useEffect(() => {
    const controller = new AbortController();
    listDoctorVisitHistory(
      term,
      page,
      controller.signal,
      patientProfileId,
    ).then(
      (data) => {
        if (!controller.signal.aborted) setResult({ request, data });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setResult({ request, error });
      },
    );
    return () => controller.abort();
  }, [term, page, request, patientProfileId]);

  return (
    <div className="@container min-w-0 space-y-4">
      <PageHeader
        title="Lịch sử khám bệnh"
        description="Tra cứu các lượt khám đã hoàn tất và có kết quả."
      />
      {patient ? (
        <section className="grid items-center gap-3 rounded-xl border border-primary/20 bg-card p-4 @xl:grid-cols-[minmax(0,1fr)_auto]">
          <h2 className="min-w-0 text-lg font-semibold wrap-anywhere">
            {patient.patientName}
            <span className="mt-1 block text-sm font-normal text-muted-foreground">
              Mã bệnh nhân: {patient.patientCode ?? "—"}
            </span>
          </h2>
          <Button
            variant="outline"
            className="h-10 justify-self-start text-primary"
            onClick={() => setPatient(undefined)}
          >
            <ArrowLeft aria-hidden />
            Về danh sách hồ sơ
          </Button>
        </section>
      ) : (
        <form
          aria-label="Tìm hồ sơ bệnh nhân"
          className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4"
          onSubmit={(event) => {
            event.preventDefault();
            setSearch(input.trim());
            setPage(0);
            setRevision((value) => value + 1);
          }}
        >
          <label className="grid w-full min-w-0 gap-2 text-sm font-medium @xl:max-w-sm @xl:flex-1">
            Tên bệnh nhân hoặc số CCCD
            <Input
              type="search"
              placeholder="Nhập tên hoặc số CCCD"
              maxLength={100}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              className="h-10"
            />
          </label>
          <Button type="submit" className="h-10">
            <Search aria-hidden />
            Tìm kiếm
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-10"
            onClick={() => {
              setInput("");
              setSearch("");
              setPage(0);
              setRevision((value) => value + 1);
            }}
          >
            <RotateCcw aria-hidden />
            Xóa bộ lọc
          </Button>
        </form>
      )}
      {data ? (
        <>
          {data.items.length ? (
            <ul
              aria-label={patient ? "Lượt khám đã hoàn tất" : "Danh sách hồ sơ"}
              className="space-y-3"
            >
              {data.items.map((visit) => (
                <li key={patient ? visit.visitId : visit.patientProfileId}>
                  <article className="grid min-w-0 gap-3 rounded-xl border bg-card p-4 @xl:grid-cols-[minmax(0,1fr)_auto] @xl:items-center">
                    {patient ? (
                      <div className="flex items-center gap-3">
                        <VisitDateTile finishedAt={visit.finishedAt} />
                        <p className="text-base font-semibold">
                          Thời gian hoàn tất
                        </p>
                      </div>
                    ) : (
                      <div className="min-w-0 space-y-1 wrap-anywhere">
                        <h2 className="text-base font-semibold">
                          {visit.patientName}
                        </h2>
                        <p className="text-sm text-muted-foreground">
                          Mã bệnh nhân: {visit.patientCode ?? "—"}
                        </p>
                        <p className="flex items-start gap-2 text-sm text-muted-foreground">
                          <CalendarClock
                            aria-hidden
                            className="mt-0.5 size-4 shrink-0 text-primary"
                          />
                          <span className="flex flex-wrap items-baseline gap-x-2">
                            Lượt khám gần nhất
                            {visit.finishedAt ? (
                              <time
                                dateTime={visit.finishedAt}
                                className="font-semibold text-foreground tabular-nums"
                              >
                                {formatDateTime(visit.finishedAt)}
                              </time>
                            ) : (
                              "—"
                            )}
                          </span>
                        </p>
                      </div>
                    )}
                    <div className="flex justify-end border-t pt-3 @xl:border-0 @xl:pt-0">
                      {patient ? (
                        <Link
                          className={buttonVariants({
                            variant: "outline",
                            className: "h-10 text-primary",
                          })}
                          href={doctorVisitHref(visit.visitId, "closing")}
                        >
                          <FileText aria-hidden />
                          Xem kết quả
                        </Link>
                      ) : (
                        <Button
                          variant="outline"
                          className="h-10 text-primary"
                          onClick={() => {
                            setVisitPage(0);
                            setPatient(visit);
                          }}
                        >
                          Xem hồ sơ
                          <ChevronRight aria-hidden />
                        </Button>
                      )}
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-lg border bg-card p-8 text-center">
              {term
                ? "Không tìm thấy hồ sơ phù hợp."
                : "Chưa có lượt khám nào có kết quả."}
            </p>
          )}
          {(page > 0 || data.hasMore) && (
            <nav
              aria-label="Phân trang lịch sử khám bệnh"
              className="flex flex-wrap items-center justify-end gap-3 rounded-xl border bg-card px-4 py-3"
            >
              <Button
                variant="outline"
                disabled={page === 0}
                onClick={() => setPage(page - 1)}
              >
                Trước
              </Button>
              <span className="text-sm text-muted-foreground">
                Trang {page + 1}
              </span>
              <Button
                variant="outline"
                disabled={!data.hasMore}
                onClick={() => setPage(page + 1)}
              >
                Sau
              </Button>
            </nav>
          )}
        </>
      ) : (
        <DoctorLoadState
          loading={!current}
          error={current && "error" in current ? current.error : undefined}
          retry={() => setRevision((value) => value + 1)}
        />
      )}
    </div>
  );
}

function VisitDateTile({ finishedAt }: { finishedAt: string | null }) {
  const date = finishedAt ? formatDate(finishedAt) : "—";
  const [day, month, year] = date.split("/");

  if (!finishedAt || !month || !year) {
    return (
      <span className="grid min-h-20 w-20 shrink-0 place-items-center rounded-lg bg-primary/5 text-primary">
        —
      </span>
    );
  }

  const time = formatTime(finishedAt);
  return (
    <time
      dateTime={finishedAt}
      className="flex w-20 shrink-0 flex-col items-center gap-1 rounded-lg bg-primary/5 px-1 py-2 text-center tabular-nums"
    >
      <span className="sr-only">{`${date} ${time}`}</span>
      <span
        aria-hidden
        className="text-2xl leading-none font-semibold text-primary"
      >
        {day}
      </span>
      <span aria-hidden className="text-xs text-muted-foreground">
        {month}/{year}
      </span>
      <span
        aria-hidden
        className="border-t border-primary/15 px-1 pt-1 text-sm font-semibold text-primary"
      >
        {time}
      </span>
    </time>
  );
}
