"use client";

import { TableFrame } from "@/components/admin/TableFrame";
import { TablePagination } from "@/components/admin/TablePagination";
import { TableStateRows } from "@/components/admin/TableStateRows";
import { PageHeader } from "@/components/PageHeader";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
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
import { formatCurrencyVnd } from "@/lib/format/formatCurrencyVnd";
import { formatDateTime } from "@/lib/format/formatDate";
import { formatAppMessage } from "@/lib/messages/appMessages";
import { usePaymentRecordList } from "@/hooks/usePaymentRecordList";
import {
  invoiceSourceLabel,
  paymentChannelLabel,
} from "@/lib/domain/billingLabels";
import { PaymentDetailDialog } from "@/components/billing/PaymentDetailDialog";
import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RefundHistoryPanel } from "./RefundHistoryPanel";

/**
 * Màn Lịch sử thanh toán (admin, owner), chỉ để xem: tab "Thu tiền" là các giao dịch đã xác nhận,
 * tab "Hoàn tiền" là các khoản đã hoàn cho bệnh nhân.
 */
export function PaymentHistoryManagement() {
  return (
    <>
      <PageHeader
        title="Lịch sử thanh toán"
        description="Các khoản đã thu và đã hoàn cho bệnh nhân. Chỉ để xem."
      />
      <Tabs defaultValue="payments" className="gap-4">
        <TabsList className="w-full sm:w-fit">
          <TabsTrigger value="payments">Thu tiền</TabsTrigger>
          <TabsTrigger value="refunds">Hoàn tiền</TabsTrigger>
        </TabsList>
        <TabsContent value="payments">
          <PaymentCollectionPanel />
        </TabsContent>
        <TabsContent value="refunds">
          <RefundHistoryPanel />
        </TabsContent>
      </Tabs>
    </>
  );
}

/** Các giao dịch thu tiền đã xác nhận, theo thời điểm thu. */
function PaymentCollectionPanel() {
  const history = usePaymentRecordList();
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
          <Label htmlFor="payment-from">Từ ngày</Label>
          <Input
            id="payment-from"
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
          <Label htmlFor="payment-to">Đến ngày</Label>
          <Input
            id="payment-to"
            type="date"
            value={history.range.to}
            onChange={(event) =>
              history.setDateRange({
                from: history.range.from,
                to: event.target.value,
              })
            }
          />
          {rangeInvalid && (
            <p role="alert" className="text-sm text-destructive">
              {formatAppMessage("MSG-54")}
            </p>
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="payment-source-type">Loại hóa đơn</Label>
          <NativeSelect
            id="payment-source-type"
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
                  : "Chưa có giao dịch nào trong khoảng ngày này."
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
                        onClick={() =>
                          setSelected({
                            paymentId: payment.id,
                            patientCode: payment.patientCode,
                            sourceType: payment.sourceType,
                          })
                        }
                        type="button"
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
          mode="detail"
          paymentId={selected.paymentId}
          patientCode={selected.patientCode}
          sourceType={selected.sourceType}
          onClose={() => setSelected(null)}
        />
      ) : null}
    </>
  );
}
