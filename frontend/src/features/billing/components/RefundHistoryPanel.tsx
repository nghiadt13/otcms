"use client";

import { TableFrame } from "@/components/admin/TableFrame";
import { TablePagination } from "@/components/admin/TablePagination";
import { TableStateRows } from "@/components/admin/TableStateRows";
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
import { useRefundList } from "../hooks/useRefundList";
import {
  RefundMethodBadge,
  RefundMethodDetail,
  RefundMethodFilter,
  RefundReceiptBadge,
} from "./RefundMethodDetails";

/** Tab "Hoàn tiền" của Lịch sử thanh toán: các khoản đã hoàn, lọc theo cách nhận. Chỉ để xem. */
export function RefundHistoryPanel() {
  const refunds = useRefundList("REFUNDED");
  const showData = !refunds.loading && !refunds.error;

  return (
    <>
      <div className="mb-4">
        <RefundMethodFilter
          id="refund-history-method"
          value={refunds.method}
          onChange={refunds.selectMethod}
        />
      </div>
      <TableFrame>
        <Table className="min-w-[960px]">
          <TableHeader>
            <TableRow>
              <TableHead>Hóa đơn</TableHead>
              <TableHead>Bệnh nhân</TableHead>
              <TableHead>Khoản</TableHead>
              <TableHead className="text-right">Số tiền</TableHead>
              <TableHead>Cách nhận</TableHead>
              <TableHead>Thời điểm hoàn</TableHead>
              <TableHead>Phản hồi bệnh nhân</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableStateRows
              colSpan={7}
              loading={refunds.loading}
              error={refunds.error}
              empty={showData && refunds.items.length === 0}
              onRetry={refunds.reload}
              emptyText="Chưa có khoản nào được hoàn tiền."
            />
            {showData
              ? refunds.items.map((item) => (
                  <TableRow key={item.itemId}>
                    <TableCell className="font-medium tabular-nums">
                      {item.invoiceNumber}
                    </TableCell>
                    <TableCell className="break-words whitespace-normal">
                      {item.patientName}
                    </TableCell>
                    <TableCell className="break-words whitespace-normal">
                      {item.description}
                      {item.refundNote ? (
                        <p className="mt-1 text-xs text-muted-foreground">
                          Ghi chú hoàn tiền: {item.refundNote}
                        </p>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap tabular-nums">
                      {formatCurrencyVnd(item.amount)}
                    </TableCell>
                    <TableCell>
                      <RefundMethodBadge item={item} />
                      <RefundMethodDetail item={item} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap tabular-nums">
                      {item.refundedAt ? formatDateTime(item.refundedAt) : "—"}
                    </TableCell>
                    <TableCell>
                      <RefundReceiptBadge item={item} />
                    </TableCell>
                  </TableRow>
                ))
              : null}
          </TableBody>
        </Table>
      </TableFrame>
      {showData ? (
        <TablePagination
          page={refunds.page}
          totalPages={refunds.totalPages}
          totalItems={refunds.totalItems}
          onPageChange={refunds.setPage}
        />
      ) : null}
    </>
  );
}
