"use client";

import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Search,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { TableFrame } from "@/components/admin/TableFrame";
import { TableStateRows } from "@/components/admin/TableStateRows";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  listDoctorVisitHistory,
  type DoctorExamQueueItem,
} from "@/lib/api/examQueueApi";
import { toQueryString } from "@/lib/api/pagination";
import { formatDateTime } from "@/lib/format/formatDate";
import { doctorVisitHref } from "@/lib/routes/doctorRoutes";
import { doctorErrorMessage } from "../schema/doctorErrors";

type HistoryPage = Awaited<ReturnType<typeof listDoctorVisitHistory>>;
type HistoryState =
  { request: string; data: HistoryPage } | { request: string; error: unknown };

function parsePage(value: string | null): number {
  if (!value) return 0;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 0;
}

function DoctorVisitHistoryContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const search = searchParams.get("search") ?? "";
  const patientProfileId = searchParams.get("patientId") || undefined;
  const page = parsePage(searchParams.get("page"));

  const [input, setInput] = useState(search);
  const [prevUrlSearch, setPrevUrlSearch] = useState(search);
  if (prevUrlSearch !== search) {
    setPrevUrlSearch(search);
    setInput(search);
  }

  const [cachedPatient, setCachedPatient] = useState<DoctorExamQueueItem>();
  const term = patientProfileId ? "" : search;
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<HistoryState>();
  const request = JSON.stringify([term, page, revision, patientProfileId]);
  const current = result?.request === request ? result : undefined;
  const data = current && "data" in current ? current.data : undefined;
  const errorMessage =
    current && "error" in current ? doctorErrorMessage(current.error) : null;

  const patientInfo = patientProfileId
    ? cachedPatient?.patientProfileId === patientProfileId
      ? cachedPatient
      : data?.items[0]
    : undefined;

  function navigate(next: {
    search?: string;
    page?: number;
    patientId?: string;
  }) {
    const query = toQueryString({
      search: next.patientId ? undefined : next.search || undefined,
      page: next.page && next.page > 0 ? next.page : undefined,
      patientId: next.patientId || undefined,
    });
    router.push(`${pathname}${query}`);
  }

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
      <PageHeader title="Lịch sử khám bệnh" />
      {patientProfileId ? (
        <section className="grid items-center gap-3 rounded-xl border border-primary/20 bg-card p-4 @xl:grid-cols-[minmax(0,1fr)_auto]">
          {patientInfo ? (
            <h2 className="min-w-0 text-lg font-semibold wrap-anywhere">
              {patientInfo.patientName}
              <span className="mt-1 block text-sm font-normal text-muted-foreground">
                Mã bệnh nhân: {patientInfo.patientCode ?? "—"}
              </span>
            </h2>
          ) : (
            <div className="min-w-0" />
          )}
          <Button
            variant="outline"
            className="h-10 justify-self-start text-primary"
            onClick={() => navigate({})}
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
            navigate({ search: input.trim(), page: 0 });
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
              navigate({});
              setRevision((value) => value + 1);
            }}
          >
            <RotateCcw aria-hidden />
            Xóa bộ lọc
          </Button>
        </form>
      )}
      <TableFrame>
        <Table className="min-w-[36rem]">
          <TableHeader>
            <TableRow>
              <TableHead>Mã bệnh nhân</TableHead>
              <TableHead>Tên bệnh nhân</TableHead>
              <TableHead>
                {patientProfileId ? "Thời gian hoàn tất" : "Lượt khám gần nhất"}
              </TableHead>
              <TableHead className="text-right">Tác vụ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableStateRows
              colSpan={4}
              loading={!current}
              error={errorMessage}
              empty={Boolean(data && data.items.length === 0)}
              onRetry={() => setRevision((value) => value + 1)}
              emptyText={
                term
                  ? "Không tìm thấy hồ sơ phù hợp."
                  : "Chưa có lượt khám nào có kết quả."
              }
            />
            {data?.items.map((visit) => (
              <TableRow
                key={patientProfileId ? visit.visitId : visit.patientProfileId}
              >
                <TableCell>{visit.patientCode ?? "—"}</TableCell>
                <TableCell className="font-medium">
                  {visit.patientName}
                </TableCell>
                <TableCell className="tabular-nums">
                  {visit.finishedAt ? formatDateTime(visit.finishedAt) : "—"}
                </TableCell>
                <TableCell className="text-right">
                  {patientProfileId ? (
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
                        setCachedPatient(visit);
                        navigate({
                          patientId: visit.patientProfileId,
                          page: 0,
                        });
                      }}
                    >
                      Xem hồ sơ
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableFrame>
      {data && (page > 0 || data.hasMore) && (
        <nav
          aria-label="Phân trang"
          className="mt-3 flex flex-wrap items-center justify-between gap-3 px-1 text-sm"
        >
          <p className="text-muted-foreground tabular-nums">Trang {page + 1}</p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 0}
              onClick={() =>
                navigate({
                  search,
                  patientId: patientProfileId,
                  page: page - 1,
                })
              }
            >
              <ChevronLeft data-icon="inline-start" />
              Trước
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!data.hasMore}
              onClick={() =>
                navigate({
                  search,
                  patientId: patientProfileId,
                  page: page + 1,
                })
              }
            >
              Sau
              <ChevronRight data-icon="inline-end" />
            </Button>
          </div>
        </nav>
      )}
    </div>
  );
}

export function DoctorVisitHistoryScreen() {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="Lịch sử khám bệnh" />
          <Skeleton className="h-64 w-full rounded-xl" />
        </>
      }
    >
      <DoctorVisitHistoryContent />
    </Suspense>
  );
}
