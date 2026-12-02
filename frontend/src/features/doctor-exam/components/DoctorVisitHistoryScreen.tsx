"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  listDoctorVisitHistory,
  type DoctorExamQueueItem,
} from "@/lib/api/examQueueApi";
import { formatDateTime } from "@/lib/format/formatDate";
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
    <>
      <PageHeader
        title="Lịch sử khám bệnh"
        description="Tra cứu các lượt khám đã hoàn tất và có kết quả."
      />
      {patient ? (
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <Button variant="outline" onClick={() => setPatient(undefined)}>
            Về danh sách hồ sơ
          </Button>
          <h2 className="font-semibold">
            {patient.patientName} · {patient.patientCode ?? "—"}
          </h2>
        </div>
      ) : (
        <form
          className="mb-4 flex flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            setSearch(input.trim());
            setPage(0);
            setRevision((value) => value + 1);
          }}
        >
          <Input
            type="search"
            aria-label="Tên bệnh nhân hoặc số CCCD"
            placeholder="Tìm theo tên bệnh nhân hoặc số CCCD"
            maxLength={100}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            className="w-full sm:max-w-sm"
          />
          <Button type="submit">Tìm kiếm</Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setInput("");
              setSearch("");
              setPage(0);
              setRevision((value) => value + 1);
            }}
          >
            Xóa bộ lọc
          </Button>
        </form>
      )}
      {data ? (
        <>
          {data.items.length ? (
            <div className="overflow-x-auto rounded-lg border bg-card">
              <table className="w-full min-w-[36rem] text-left text-sm">
                <thead className="border-b bg-muted/50">
                  <tr>
                    <th scope="col" className="p-3">
                      Mã bệnh nhân
                    </th>
                    <th scope="col" className="p-3">
                      Tên bệnh nhân
                    </th>
                    <th scope="col" className="p-3">
                      {patient ? "Thời gian hoàn tất" : "Lượt khám gần nhất"}
                    </th>
                    <th scope="col" className="p-3 text-right">
                      Tác vụ
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((visit) => (
                    <tr
                      key={patient ? visit.visitId : visit.patientProfileId}
                      className="border-b last:border-b-0"
                    >
                      <td className="p-3">{visit.patientCode ?? "—"}</td>
                      <td className="p-3 font-medium">{visit.patientName}</td>
                      <td className="p-3">
                        {visit.finishedAt
                          ? formatDateTime(visit.finishedAt)
                          : "—"}
                      </td>
                      <td className="p-3 text-right">
                        {patient ? (
                          <Link
                            className={buttonVariants({
                              size: "sm",
                              variant: "outline",
                            })}
                            href={doctorVisitHref(visit.visitId, "closing")}
                          >
                            Xem kết quả
                          </Link>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setVisitPage(0);
                              setPatient(visit);
                            }}
                          >
                            Xem hồ sơ
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="rounded-lg border bg-card p-8 text-center">
              {term
                ? "Không tìm thấy hồ sơ phù hợp."
                : "Chưa có lượt khám nào có kết quả."}
            </p>
          )}
          {(page > 0 || data.hasMore) && (
            <div className="mt-4 flex items-center justify-end gap-3">
              <Button
                variant="outline"
                disabled={page === 0}
                onClick={() => setPage(page - 1)}
              >
                Trước
              </Button>
              <span>Trang {page + 1}</span>
              <Button
                variant="outline"
                disabled={!data.hasMore}
                onClick={() => setPage(page + 1)}
              >
                Sau
              </Button>
            </div>
          )}
        </>
      ) : (
        <DoctorLoadState
          loading={!current}
          error={current && "error" in current ? current.error : undefined}
          retry={() => setRevision((value) => value + 1)}
        />
      )}
    </>
  );
}
