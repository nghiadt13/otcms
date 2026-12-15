"use client";

import { useState } from "react";
import { TableFrame } from "@/components/admin/TableFrame";
import { TablePagination } from "@/components/admin/TablePagination";
import { TableStateRows } from "@/components/admin/TableStateRows";
import { PageHeader } from "@/components/PageHeader";
import { RefreshButton } from "@/components/RefreshButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  handOverCounterRefund,
  hasOpenRefundDispute,
  refundMethodOf,
  rejectRefundRequest,
  requestRefundApproval,
  resolveRefundDispute,
  type RefundItem,
  type RefundTab,
} from "@/lib/api/refundsApi";
import { formatCurrencyVnd } from "@/lib/format/formatCurrencyVnd";
import { formatDateTime, todayIsoDate } from "@/lib/format/formatDate";
import { useRefundList } from "../hooks/useRefundList";
import { RefundBankTransferDialog } from "./RefundBankTransferDialog";
import { RefundConfirmDialog } from "./RefundConfirmDialog";
import {
  RefundMethodBadge,
  RefundMethodDetail,
  RefundMethodFilter,
  RefundReceiptBadge,
} from "./RefundMethodDetails";
import { RefundNoteDialog } from "./RefundNoteDialog";

const TABS: { value: RefundTab; label: string }[] = [
  { value: "PENDING", label: "Chờ hoàn tiền" },
  { value: "REFUNDED", label: "Đã hoàn tiền" },
];

type Step =
  | "confirm"
  | "request"
  | "reject"
  | "handover"
  | "dispute-verified"
  | "dispute-retransfer";

/**
 * Màn Chờ hoàn tiền: khoản REFUND_PENDING do lịch bị hủy bởi phòng khám, chỉ định không thực hiện
 * được hoặc webhook tới muộn. Không gọi API hoàn tiền của PayOS. Admin/owner xác nhận đã hoàn hoặc từ
 * chối yêu cầu của lễ tân. Lễ tân tự ghi "Đã đưa tiền" cho khoản bệnh nhân hẹn nhận tại quầy (kèm cách
 * xác minh người nhận); khoản khác thì gửi yêu cầu để admin duyệt. Mọi bước ghi audit ở BE.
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
  const colSpan = 8;

  return (
    <>
      <PageHeader
        title={isPending ? "Chờ hoàn tiền" : "Đã hoàn tiền"}
        actions={
          <RefreshButton loading={refunds.loading} onClick={refunds.reload} />
        }
      />
      <div className="mb-4 flex flex-wrap items-end gap-4">
        <div
          role="group"
          aria-label="Trạng thái hoàn tiền"
          className="flex gap-2"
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
        <RefundMethodFilter
          id="refund-method-filter"
          value={refunds.method}
          onChange={refunds.selectMethod}
        />
        <div className="space-y-1.5">
          <Label htmlFor="refund-pickup-date-filter">Ngày hẹn nhận tiền</Label>
          <div className="flex gap-2">
            <Input
              id="refund-pickup-date-filter"
              type="date"
              className="w-full sm:w-44"
              value={refunds.pickupDate ?? ""}
              onChange={(event) =>
                refunds.selectPickupDate(event.target.value || undefined)
              }
            />
            <Button
              variant="outline"
              onClick={() => refunds.selectPickupDate(todayIsoDate())}
            >
              Hôm nay
            </Button>
            {refunds.pickupDate ? (
              <Button
                variant="ghost"
                onClick={() => refunds.selectPickupDate(undefined)}
              >
                Bỏ lọc ngày
              </Button>
            ) : null}
          </div>
        </div>
      </div>
      <TableFrame>
        <Table className="min-w-[1040px]">
          <TableHeader>
            <TableRow>
              <TableHead>Bệnh nhân</TableHead>
              <TableHead>Hóa đơn</TableHead>
              <TableHead>Khoản</TableHead>
              <TableHead className="text-right">Số tiền</TableHead>
              <TableHead>Cách nhận</TableHead>
              <TableHead>Lý do</TableHead>
              {isPending ? (
                <TableHead>Gửi yêu cầu lúc</TableHead>
              ) : (
                <TableHead>Phản hồi bệnh nhân</TableHead>
              )}
              <TableHead className="text-right">
                {isPending ? "Thao tác" : "Đã hoàn lúc"}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableStateRows
              colSpan={colSpan}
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
                    <TableCell>
                      <RefundMethodBadge item={item} />
                      <RefundMethodDetail item={item} />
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
                    {isPending ? (
                      <TableCell className="whitespace-nowrap tabular-nums">
                        {item.refundRequestedAt || item.requestedAt
                          ? formatDateTime(
                              (item.refundRequestedAt ?? item.requestedAt)!,
                            )
                          : "—"}
                      </TableCell>
                    ) : (
                      <TableCell>
                        <RefundReceiptBadge item={item} />
                      </TableCell>
                    )}
                    <TableCell className="text-right">
                      {isPending ? (
                        <div className="flex flex-wrap justify-end gap-2">
                          {isReception ? (
                            item.method === "COUNTER" ? (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  setTarget({ item, step: "handover" })
                                }
                              >
                                Đã đưa tiền cho bệnh nhân
                              </Button>
                            ) : item.requestedAt ? (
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
                      ) : (
                        <>
                          {item.refundedAt
                            ? formatDateTime(item.refundedAt)
                            : "—"}
                          {!isReception && hasOpenRefundDispute(item) ? (
                            <div className="mt-2 flex flex-wrap gap-2">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  setTarget({ item, step: "dispute-verified" })
                                }
                              >
                                Đã kiểm tra, tiền đã gửi
                              </Button>
                              {refundMethodOf(item) === "BANK_TRANSFER" ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    setTarget({
                                      item,
                                      step: "dispute-retransfer",
                                    })
                                  }
                                >
                                  Đã chuyển lại
                                </Button>
                              ) : null}
                            </div>
                          ) : null}
                        </>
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
      {target?.step === "confirm" &&
      refundMethodOf(target.item) === "BANK_TRANSFER" ? (
        <RefundBankTransferDialog
          item={target.item}
          onClose={() => setTarget(null)}
          onConfirmed={() => {
            setTarget(null);
            refunds.reload();
          }}
        />
      ) : null}
      {target?.step === "confirm" &&
      refundMethodOf(target.item) === "COUNTER" ? (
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
      {target?.step === "handover" ? (
        <RefundNoteDialog
          title="Xác nhận đã đưa tiền cho bệnh nhân?"
          description={`${target.item.patientName} · ${target.item.description} · ${formatCurrencyVnd(target.item.amount)}. Bạn được ghi nhận là người đã hoàn tiền; bệnh nhân sẽ được hỏi xác nhận đã nhận tiền.`}
          label="Cách xác minh người nhận (bắt buộc), ví dụ: đã đối chiếu CCCD"
          required
          submitLabel="Đã đưa tiền"
          successText="Đã ghi nhận hoàn tiền tại quầy."
          submit={(note) => handOverCounterRefund(target.item.itemId, note)}
          onClose={() => setTarget(null)}
          onDone={() => {
            setTarget(null);
            refunds.reload();
          }}
        />
      ) : null}
      {target?.step === "dispute-verified" ||
      target?.step === "dispute-retransfer" ? (
        <RefundNoteDialog
          title={
            target.step === "dispute-retransfer"
              ? "Xác nhận đã chuyển lại tiền?"
              : "Xác nhận tiền hoàn đã được gửi?"
          }
          description={`${target.item.patientName} · ${target.item.description} · ${formatCurrencyVnd(target.item.amount)}. ${
            target.step === "dispute-retransfer"
              ? "Chuyển lại tới đúng tài khoản bệnh nhân đã xác minh; bệnh nhân sẽ được hỏi xác nhận đã nhận tiền lần nữa."
              : "Bệnh nhân sẽ nhận thông báo kết quả kiểm tra và được hướng dẫn liên hệ lễ tân nếu vẫn chưa thấy tiền."
          }`}
          label={
            target.step === "dispute-retransfer"
              ? "Mã giao dịch chuyển lại (bắt buộc)"
              : "Kết quả kiểm tra (bắt buộc), ví dụ: sao kê cho thấy đã ghi có ngày 12/12"
          }
          required
          submitLabel={
            target.step === "dispute-retransfer"
              ? "Đã chuyển lại"
              : "Xác nhận đã gửi"
          }
          successText="Đã ghi nhận kết quả xử lý."
          submit={(note) =>
            resolveRefundDispute(
              target.item.itemId,
              target.step === "dispute-retransfer"
                ? "RETRANSFERRED"
                : "VERIFIED_SENT",
              note,
            )
          }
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
