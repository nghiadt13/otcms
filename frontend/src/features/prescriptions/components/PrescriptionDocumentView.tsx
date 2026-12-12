import { Pill, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDate } from "@/lib/format/formatDate";
import { cn } from "@/lib/utils";
import type { PrescriptionDocument } from "../types/prescription";
import styles from "./PrescriptionDocumentView.module.css";

/**
 * Đơn thuốc dạng trang HTML để in (không có tệp PDF riêng). Đầu đơn gồm phòng khám,
 * bác sĩ, ngày, người bệnh, chẩn đoán; bảng thuốc gồm tên, liều, số lần, cách dùng.
 */
export function PrescriptionDocumentView({
  document,
}: {
  document: PrescriptionDocument;
}) {
  const { patient } = document;
  return (
    <>
      <div className="flex justify-end print:hidden">
        <Button
          variant="outline"
          className="h-11 w-full cursor-pointer px-5 text-base motion-reduce:transition-none sm:w-auto"
          onClick={() => window.print()}
        >
          <Printer aria-hidden />
          In đơn thuốc
        </Button>
      </div>
      <article
        aria-label="Đơn thuốc"
        className={cn(
          styles.printArea,
          "mt-4 space-y-6 rounded-xl border bg-card p-4 text-base sm:p-6",
        )}
      >
        <header className="space-y-4 border-b pb-5">
          <p className="text-lg font-semibold">{document.clinicName}</p>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:gap-x-6">
            <div>
              <dt className="text-sm text-muted-foreground">Ngày kê đơn</dt>
              <dd className="font-medium tabular-nums">
                {formatDate(document.issuedAt)}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Mã bệnh nhân</dt>
              <dd className="font-medium tabular-nums">
                {patient.patientCode || "Chưa cập nhật"}
              </dd>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <dt className="text-sm text-muted-foreground">Bác sĩ kê đơn</dt>
              <dd className="font-medium">{document.doctorName}</dd>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <dt className="text-sm text-muted-foreground">Người bệnh</dt>
              <dd className="break-words">
                {patient.fullName}, sinh ngày{" "}
                <span className="tabular-nums">
                  {formatDate(patient.dateOfBirth)}
                </span>
              </dd>
            </div>
            <div className="col-span-2 rounded-lg border border-primary/15 bg-secondary/40 px-3.5 py-2.5">
              <dt className="text-sm font-medium text-primary">Chẩn đoán</dt>
              <dd className="mt-0.5 break-words font-medium">
                {document.diagnosis}
              </dd>
            </div>
          </dl>
        </header>

        <section
          aria-labelledby="prescription-items-title"
          className="space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 id="prescription-items-title" className="text-lg font-semibold">
              Thuốc đã kê
            </h2>
            <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-primary tabular-nums">
              {document.items.length} loại
            </span>
          </div>

          <ul className="space-y-3 sm:hidden print:hidden">
            {document.items.map((item, lineIndex) => (
              <li
                key={lineIndex}
                className="space-y-3 rounded-xl border bg-secondary/20 p-4"
              >
                <div className="flex items-start gap-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                    <Pill aria-hidden className="size-4" />
                  </span>
                  <p className="min-w-0 flex-1 pt-0.5 text-base font-semibold break-words">
                    {item.medicine}
                  </p>
                </div>
                <dl className="grid grid-cols-2 gap-3 rounded-lg border bg-card p-3 text-sm">
                  <div>
                    <dt className="text-muted-foreground">Liều dùng</dt>
                    <dd className="mt-0.5 font-medium break-words">
                      {item.dose}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Số lần</dt>
                    <dd className="mt-0.5 font-medium break-words">
                      {item.frequency}
                    </dd>
                  </div>
                </dl>
                <div className="text-sm">
                  <p className="text-muted-foreground">Cách dùng</p>
                  <p className="mt-0.5 leading-relaxed break-words">
                    {item.usage}
                  </p>
                </div>
              </li>
            ))}
          </ul>

          <div className="hidden sm:block print:block">
            <Table className="text-base">
              <TableHeader>
                <TableRow>
                  <TableHead className="text-muted-foreground">Thuốc</TableHead>
                  <TableHead className="text-muted-foreground">
                    Liều dùng
                  </TableHead>
                  <TableHead className="text-muted-foreground">
                    Số lần
                  </TableHead>
                  <TableHead className="text-muted-foreground">
                    Cách dùng
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {document.items.map((item, lineIndex) => (
                  <TableRow key={lineIndex}>
                    <TableCell className="font-medium whitespace-normal">
                      {item.medicine}
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      {item.dose}
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      {item.frequency}
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      {item.usage}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </section>
      </article>
    </>
  );
}
