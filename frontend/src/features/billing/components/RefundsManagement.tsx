"use client";

import { useState } from "react";
import { TableFrame } from "@/components/admin/TableFrame";
import { TablePagination } from "@/components/admin/TablePagination";
import { TableStateRows } from "@/components/admin/TableStateRows";
import { PageHeader } from "@/components/PageHeader";
import { RefreshButton } from "@/components/RefreshButton";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  rejectRefundRequest,
  requestRefundApproval,
  type RefundItem,
  type RefundTab,
} from "@/lib/api/refundsApi";
import { formatCurrencyVnd } from "@/lib/format/formatCurrencyVnd";
import { formatDateTime } from "@/lib/format/formatDate";
import { useRefundList } from "../hooks/useRefundList";
import { RefundConfirmDialog } from "./RefundConfirmDialog";
import { RefundNoteDialog } from "./RefundNoteDialog";

const TABS: { value: RefundTab; label: string }[] = [
  { value: "PENDING", label: "Chờ hoàn tiền" },
  { value: "REFUNDED", label: "Đã hoàn tiền" },
];

type Step = "confirm" | "request" | "reject";

/**
 * Màn Chờ hoàn tiền: khoản REFUND_PENDING do lịch bị hủy bởi phòng khám, chỉ định không thực hiện
 * được hoặc webhook tới muộn. Không gọi API hoàn tiền của PayOS. Lễ tân (`reception`) chỉ gửi yêu cầu
 * để admin duyệt; admin/owner duyệt (xác nhận đã hoàn) hoặc từ chối yêu cầu. Mọi bước ghi audit ở BE.
 */
export function RefundsManagement({
  role = "admin",
}: {
  role?: "admin" | "reception";
}) {
  const refunds = useRefundList();
  const [target, setTarget] = useState<{ item: RefundItem; step: Step } | null>(
    null,
  );
  const isReception = role === "reception";
  const isPending = refunds.tab === "PENDING";
  const showData = !refunds.loading && !refunds.error;

  return (
    <>
      <PageHeader
        title="Chờ hoàn tiền"
        description={
          isReception
            ? "Khoản đã thu nhưng phòng khám phải hoàn. Gửi yêu cầu để admin duyệt trước khi hoàn tiền."
            : "Khoản đã thu nhưng phòng khám phải hoàn. Duyệt yêu cầu của lễ tân: hoàn tiền ngoài hệ thống, rồi bấm xác nhận."
        }
        actions={
          <RefreshButton loading={refunds.loading} onClick={refunds.reload} />
        }
      />
      <div
        role="group"
        aria-label="Trạng thái hoàn tiền"
        className="mb-4 flex gap-2"
      >
        {TABS.map((tab) => (
          <Button
            key={tab.value}
            variant={refunds.tab === tab.value ? "default" : "outline"}
            aria-pressed={refunds.tab === tab.value}
            onClick={() => refunds.selectTab(tab.value)}
          >
            {tab.label}
          </Button>
        ))}
      </div>
      <TableFrame>
        <Table className="min-w-[860px]">
          <TableHeader>
            <TableRow>
              <TableHead>Bệnh nhân</TableHead>
              <TableHead>Hóa đơn</TableHead>
              <TableHead>Khoản</TableHead>
              <TableHead className="text-right">Số tiền</TableHead>
              <TableHead>Lý do</TableHead>
              <TableHead>{isPending ? "Thao tác" : "Đã hoàn lúc"}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableStateRows
              colSpan={6}
              loading={refunds.loading}
              error={refunds.error}
              empty={showData && refunds.items.length === 0}
              onRetry={refunds.reload}
              emptyText={
                isPending
                  ? "Không có khoản nào chờ hoàn tiền."
                  : "Chưa có khoản nào được xác nhận đã hoàn tiền."
              }
            />
            {showData
              ? refunds.items.map((item) => (
                  <TableRow key={item.itemId}>
                    <TableCell className="break-words whitespace-normal">
                      {item.patientName}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {item.invoiceNumber}
                    </TableCell>
                    <TableCell className="break-words whitespace-normal">
                      {item.description}
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap tabular-nums">
                      {formatCurrencyVnd(item.amount)}
                    </TableCell>
                    <TableCell className="break-words whitespace-normal">
                      {item.reason ?? "—"}
                      {isPending && item.requestedAt ? (
                        <p className="text-muted-foreground mt-1 text-xs">
                          Lễ tân đã gửi yêu cầu lúc{" "}
                          {formatDateTime(item.requestedAt)}
                          {item.requestNote ? `: ${item.requestNote}` : ""}
                        </p>
                      ) : null}
                      {!isPending && item.refundNote ? (
                        <p className="text-muted-foreground mt-1 text-xs">
                          Ghi chú hoàn tiền: {item.refundNote}
                        </p>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      {isPending ? (
                        <div className="flex flex-wrap gap-2">
                          {isReception ? (
                            item.requestedAt ? (
                              <span className="text-muted-foreground text-sm">
                                Đã gửi, chờ admin duyệt
                              </span>
                            ) : (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  setTarget({ item, step: "request" })
                                }
                              >
                                Gửi yêu cầu hoàn tiền
                              </Button>
                            )
                          ) : (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  setTarget({ item, step: "confirm" })
                                }
                              >
                                Đã hoàn tiền
                              </Button>
                              {item.requestedAt ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    setTarget({ item, step: "reject" })
                                  }
                                >
                                  Từ chối
                                </Button>
                              ) : null}
                            </>
                          )}
                        </div>
                      ) : item.refundedAt ? (
                        formatDateTime(item.refundedAt)
                      ) : (
                        "—"
                      )}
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
      {target?.step === "confirm" ? (
        <RefundConfirmDialog
          item={target.item}
          onClose={() => setTarget(null)}
          onConfirmed={() => {
            setTarget(null);
            refunds.reload();
          }}
        />
      ) : null}
      {target?.step === "request" ? (
        <RefundNoteDialog
          title="Gửi yêu cầu hoàn tiền?"
          description={`${target.item.patientName} · ${target.item.description} · ${formatCurrencyVnd(target.item.amount)}. Admin sẽ duyệt trước khi hoàn tiền cho bệnh nhân.`}
          label="Ghi chú cho admin (tùy chọn)"
          required={false}
          submitLabel="Gửi yêu cầu"
          successText="Đã gửi yêu cầu hoàn tiền cho admin duyệt."
          submit={(note) => requestRefundApproval(target.item.itemId, note)}
          onClose={() => setTarget(null)}
          onDone={() => {
            setTarget(null);
            refunds.reload();
          }}
        />
      ) : null}
      {target?.step === "reject" ? (
        <RefundNoteDialog
          title="Từ chối yêu cầu hoàn tiền?"
          description={`${target.item.patientName} · ${target.item.description} · ${formatCurrencyVnd(target.item.amount)}. Khoản vẫn ở trạng thái chờ hoàn tiền; lễ tân có thể gửi lại.`}
          label="Lý do từ chối"
          required
          submitLabel="Từ chối"
          successText="Đã từ chối yêu cầu hoàn tiền."
          submit={(reason) => rejectRefundRequest(target.item.itemId, reason)}
          onClose={() => setTarget(null)}
          onDone={() => {
            setTarget(null);
            refunds.reload();
          }}
        />
      ) : null}
    </>
  );
}
