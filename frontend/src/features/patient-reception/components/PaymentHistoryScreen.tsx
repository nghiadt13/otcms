"use client";

import { useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { RefreshButton } from "@/components/RefreshButton";
import { TableFrame } from "@/components/admin/TableFrame";
import { TablePagination } from "@/components/admin/TablePagination";
import { TableStateRows } from "@/components/admin/TableStateRows";
import { PaymentDetailDialog } from "@/components/billing/PaymentDetailDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { usePaymentRecordList } from "@/hooks/usePaymentRecordList";
import {
  invoiceSourceLabel,
  paymentChannelLabel,
} from "@/lib/domain/billingLabels";
import { formatCurrencyVnd } from "@/lib/format/formatCurrencyVnd";
import { formatDateTime } from "@/lib/format/formatDate";
import { formatAppMessage } from "@/lib/messages/appMessages";
import type { ReceptionPatient } from "../api/receptionLiveApi";
import { ReceptionPatientPicker } from "./ReceptionPatientPicker";

/** Lịch sử thu tiền (UC56) cho lễ tân: khoảng ngày, loại hóa đơn, lọc theo bệnh nhân, mở biên lai. */
export function PaymentHistoryScreen() {
  const [patient, setPatient] = useState<ReceptionPatient | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  return (
    <>
      <PageHeader
        title="Lịch sử thanh toán"
        actions={
          <RefreshButton onClick={() => setRefreshKey((value) => value + 1)} />
        }
      />
      <div className="mb-4 max-w-xl space-y-3">
        <ReceptionPatientPicker
          selectedPatient={patient}
          onPick={(picked) => setPatient(picked)}
          onTyping={() => setPatient(null)}
          onClear={() => setPatient(null)}
        />
        {patient ? (
          <p className="text-sm">
            Lọc theo bệnh nhân:{" "}
            <span className="font-medium">{patient.fullName}</span>
          </p>
        ) : null}
      </div>
      <PaymentHistoryTable
        key={`${patient?.patientProfileId ?? "all"}:${refreshKey}`}
        patientId={patient?.patientProfileId}
      />
    </>
  );
}

function PaymentHistoryTable({ patientId }: { patientId?: string }) {
  const history = usePaymentRecordList(patientId ? { patientId } : undefined);
  const [selected, setSelected] = useState<{
    paymentId: string;
    patientCode: string | null;
    sourceType: string;
  } | null>(null);
  const rangeInvalid = history.rangeError !== null;
  const showData = !history.loading && !history.error && !rangeInvalid;

  return (
    <>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="reception-payment-from">Từ ngày</Label>
          <Input
            id="reception-payment-from"
            type="date"
            value={history.range.from}
            onChange={(event) =>
              history.setDateRange({
                from: event.target.value,
                to: history.range.to,
              })
            }
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="reception-payment-to">Đến ngày</Label>
          <Input
            id="reception-payment-to"
            type="date"
            value={history.range.to}
            onChange={(event) =>
              history.setDateRange({
                from: history.range.from,
                to: event.target.value,
              })
            }
          />
          {rangeInvalid ? (
            <p role="alert" className="text-sm text-destructive">
              {formatAppMessage("MSG-54")}
            </p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="reception-payment-source-type">Loại hóa đơn</Label>
          <NativeSelect
            id="reception-payment-source-type"
            className="w-full"
            value={history.sourceType}
            onChange={(event) => history.setSourceType(event.target.value)}
          >
            <NativeSelectOption value="">
              Tất cả loại hóa đơn
            </NativeSelectOption>
            <NativeSelectOption value="EXAM_FEE">Phí khám</NativeSelectOption>
            <NativeSelectOption value="CLINICAL_ROUND">
              Chỉ định cận lâm sàng
            </NativeSelectOption>
          </NativeSelect>
        </div>
      </div>
      <TableFrame>
        <Table className="min-w-[960px]">
          <TableHeader>
            <TableRow>
              <TableHead>Hóa đơn</TableHead>
              <TableHead>Mã bệnh nhân</TableHead>
              <TableHead>Loại hóa đơn</TableHead>
              <TableHead>Hình thức</TableHead>
              <TableHead className="text-right">Số tiền</TableHead>
              <TableHead>Thời gian nộp tiền</TableHead>
              <TableHead className="text-right">Chi tiết</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableStateRows
              colSpan={7}
              loading={history.loading && !rangeInvalid}
              error={rangeInvalid ? null : history.error}
              empty={!rangeInvalid && showData && history.items.length === 0}
              onRetry={history.reload}
              emptyText={
                rangeInvalid
                  ? "Chọn lại khoảng ngày để xem thanh toán."
                  : "Không có thanh toán đã xác nhận trong khoảng đã chọn."
              }
            />
            {showData
              ? history.items.map((payment) => (
                  <TableRow key={payment.id}>
                    <TableCell className="font-medium tabular-nums">
                      {payment.invoiceNumber}
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-medium tabular-nums">
                      {payment.patientCode ?? "—"}
                    </TableCell>
                    <TableCell>
                      {invoiceSourceLabel(payment.sourceType)}
                    </TableCell>
                    <TableCell>
                      {paymentChannelLabel(payment.channel)}
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap tabular-nums">
                      {formatCurrencyVnd(payment.amount)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap tabular-nums">
                      {formatDateTime(payment.confirmedAt)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        type="button"
                        onClick={() =>
                          setSelected({
                            paymentId: payment.id,
                            patientCode: payment.patientCode,
                            sourceType: payment.sourceType,
                          })
                        }
                      >
                        Chi tiết
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              : null}
          </TableBody>
        </Table>
      </TableFrame>
      {showData ? (
        <TablePagination
          page={history.page}
          totalPages={history.totalPages}
          totalItems={history.totalItems}
          onPageChange={history.setPage}
        />
      ) : null}
      {selected ? (
        <PaymentDetailDialog
          mode="receipt"
          paymentId={selected.paymentId}
          patientCode={selected.patientCode}
          sourceType={selected.sourceType}
          onClose={() => setSelected(null)}
        />
      ) : null}
    </>
  );
}
