"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Search } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { RefreshButton } from "@/components/RefreshButton";
import { StatusBadge, type StatusTone } from "@/components/admin/StatusBadge";
import { TableFrame } from "@/components/admin/TableFrame";
import { TableStateRows } from "@/components/admin/TableStateRows";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getBillingInvoice, type BillingInvoice } from "@/lib/api/billingApi";
import {
  listUnpaidInvoiceItems,
  type UnpaidInvoiceItem,
} from "@/lib/api/invoiceItemsApi";
import {
  INVOICE_ITEM_STATUS_LABELS,
  invoiceSourceLabel,
} from "@/lib/domain/billingLabels";
import { formatCurrencyVnd } from "@/lib/format/formatCurrencyVnd";
import { formatDateTime } from "@/lib/format/formatDate";
import { messageFromError } from "@/lib/messages/appMessages";
import type { ReceptionPatient } from "../api/receptionLiveApi";
import { CounterPaymentForm } from "./CounterPaymentForm";
import { PatientBillingPanel } from "./PatientBillingPanel";
import { PaymentReceiptDialog } from "./PaymentReceiptDialog";
import { ReceptionPatientPicker } from "./ReceptionPatientPicker";

type UnpaidInvoiceGroup = {
  invoiceId: string;
  invoiceNumber: string;
  patientProfileId: string;
  patientName: string;
  sourceType: string;
  orderedAt: string;
  items: UnpaidInvoiceItem[];
  totalDue: number;
  hasPending: boolean;
  hasPaymentPending: boolean;
};

function groupUnpaidByInvoice(
  items: UnpaidInvoiceItem[],
): UnpaidInvoiceGroup[] {
  const map = new Map<string, UnpaidInvoiceGroup>();
  for (const item of items) {
    const existing = map.get(item.invoiceId);
    if (existing) {
      existing.items.push(item);
      existing.totalDue += item.lineTotal;
      if (item.status === "PENDING") existing.hasPending = true;
      if (item.status === "PAYMENT_PENDING") existing.hasPaymentPending = true;
      if (item.orderedAt < existing.orderedAt) {
        existing.orderedAt = item.orderedAt;
      }
    } else {
      map.set(item.invoiceId, {
        invoiceId: item.invoiceId,
        invoiceNumber: item.invoiceNumber,
        patientProfileId: item.patientProfileId,
        patientName: item.patientName,
        sourceType: item.sourceType,
        orderedAt: item.orderedAt,
        items: [item],
        totalDue: item.lineTotal,
        hasPending: item.status === "PENDING",
        hasPaymentPending: item.status === "PAYMENT_PENDING",
      });
    }
  }
  return Array.from(map.values());
}

function groupStatusBadge(group: UnpaidInvoiceGroup): {
  label: string;
  tone: StatusTone;
} {
  if (group.hasPending && group.hasPaymentPending) {
    return { label: "Chờ thanh toán (một phần)", tone: "warning" };
  }
  if (group.hasPaymentPending && !group.hasPending) {
    return {
      label: INVOICE_ITEM_STATUS_LABELS.PAYMENT_PENDING,
      tone: "info",
    };
  }
  return { label: INVOICE_ITEM_STATUS_LABELS.PENDING, tone: "warning" };
}

/**
 * Thu phí tại quầy theo khoản (UC54): mặc định hiển thị các hóa đơn đang chờ thu, hoặc tìm
 * bệnh nhân để xem hóa đơn và thu bằng tiền mặt hoặc QR PayOS tại quầy rồi mở biên lai.
 */
export function PaymentItemsScreen() {
  const [patient, setPatient] = useState<ReceptionPatient | null>(null);
  // Tăng số này để tải lại danh sách chờ thu hoặc hóa đơn của bệnh nhân sau khi thu xong.
  const [version, setVersion] = useState(0);
  const [collecting, setCollecting] = useState<BillingInvoice | null>(null);
  const [openingInvoiceId, setOpeningInvoiceId] = useState<string | null>(null);
  const [collectError, setCollectError] = useState("");
  const [receiptId, setReceiptId] = useState<string | null>(null);

  const [unpaidItems, setUnpaidItems] = useState<UnpaidInvoiceItem[]>([]);
  const [unpaidLoading, setUnpaidLoading] = useState(true);
  const [unpaidError, setUnpaidError] = useState<string | null>(null);
  const [filterText, setFilterText] = useState("");

  function refreshUnpaid() {
    setUnpaidLoading(true);
    setUnpaidError(null);
    setVersion((value) => value + 1);
  }

  function clearPatient() {
    setPatient(null);
    setUnpaidLoading(true);
    setUnpaidError(null);
  }

  useEffect(() => {
    if (patient !== null) return;
    const controller = new AbortController();
    listUnpaidInvoiceItems({ page: 0, size: 100 }, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setUnpaidError(null);
        setUnpaidItems(res.items);
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setUnpaidError(messageFromError(cause));
      })
      .finally(() => {
        if (!controller.signal.aborted) setUnpaidLoading(false);
      });
    return () => controller.abort();
  }, [patient, version]);

  const groupedInvoices = useMemo(
    () => groupUnpaidByInvoice(unpaidItems),
    [unpaidItems],
  );

  const filteredGroups = useMemo(() => {
    const keyword = filterText.trim().toLowerCase();
    if (!keyword) return groupedInvoices;
    return groupedInvoices.filter(
      (group) =>
        group.invoiceNumber.toLowerCase().includes(keyword) ||
        group.patientName.toLowerCase().includes(keyword) ||
        group.items.some((item) =>
          item.description.toLowerCase().includes(keyword),
        ),
    );
  }, [groupedInvoices, filterText]);

  const totalFilteredDue = useMemo(
    () => filteredGroups.reduce((sum, group) => sum + group.totalDue, 0),
    [filteredGroups],
  );

  async function handleCollectInvoice(invoiceId: string) {
    if (openingInvoiceId) return;
    setOpeningInvoiceId(invoiceId);
    setCollectError("");
    try {
      const invoice = await getBillingInvoice(invoiceId);
      setCollecting(invoice);
    } catch (cause) {
      setCollectError(messageFromError(cause));
    } finally {
      setOpeningInvoiceId(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Thu phí tại quầy"
        actions={
          <RefreshButton
            loading={!patient && unpaidLoading}
            onClick={() =>
              patient ? setVersion((value) => value + 1) : refreshUnpaid()
            }
          />
        }
      />
      <div className="mb-5 max-w-xl space-y-3">
        <ReceptionPatientPicker
          selectedPatient={patient}
          onPick={(picked) => {
            setCollectError("");
            setPatient(picked);
          }}
          onTyping={clearPatient}
          onClear={clearPatient}
        />
        {patient ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm">
              Bệnh nhân: <span className="font-medium">{patient.fullName}</span>
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={clearPatient}
            >
              <ArrowLeft data-icon="inline-start" aria-hidden="true" />
              Quay lại danh sách chờ thu
            </Button>
          </div>
        ) : null}
      </div>
      {patient ? (
        <PatientBillingPanel
          key={`${patient.patientProfileId}:${version}`}
          profileId={patient.patientProfileId}
          onCollect={setCollecting}
        />
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span className="font-medium tabular-nums">
                {filteredGroups.length} hóa đơn chờ thu
              </span>
              <span className="text-muted-foreground">·</span>
              <span>
                Tổng còn thu:{" "}
                <strong className="tabular-nums">
                  {formatCurrencyVnd(totalFilteredDue)}
                </strong>
              </span>
            </div>
            <div className="relative w-full sm:w-72">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                value={filterText}
                onChange={(event) => setFilterText(event.target.value)}
                placeholder="Lọc mã hóa đơn, tên BN, dịch vụ..."
                aria-label="Lọc nhanh hóa đơn chờ thu"
                className="pl-8"
              />
            </div>
          </div>
          {collectError ? (
            <p role="alert" className="text-sm text-destructive">
              {collectError}
            </p>
          ) : null}
          <TableFrame>
            <Table className="min-w-[880px]">
              <TableHeader>
                <TableRow>
                  <TableHead>Hóa đơn</TableHead>
                  <TableHead>Bệnh nhân</TableHead>
                  <TableHead>Các khoản chờ thu</TableHead>
                  <TableHead className="text-right">Tổng còn thu</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead className="text-right">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableStateRows
                  colSpan={6}
                  loading={unpaidLoading}
                  error={unpaidError}
                  empty={
                    !unpaidLoading &&
                    !unpaidError &&
                    filteredGroups.length === 0
                  }
                  onRetry={refreshUnpaid}
                  emptyText={
                    filterText.trim()
                      ? "Không có hóa đơn chờ thu phù hợp với từ khóa lọc."
                      : "Hiện không có khoản nào đang chờ thu tại quầy."
                  }
                />
                {!unpaidLoading && !unpaidError
                  ? filteredGroups.map((group) => {
                      const badge = groupStatusBadge(group);
                      return (
                        <TableRow key={group.invoiceId}>
                          <TableCell className="whitespace-normal">
                            <p className="font-medium tabular-nums">
                              {group.invoiceNumber}
                            </p>
                            <p className="text-xs text-muted-foreground tabular-nums">
                              {formatDateTime(group.orderedAt)} ·{" "}
                              {invoiceSourceLabel(group.sourceType)}
                            </p>
                          </TableCell>
                          <TableCell className="font-medium whitespace-normal">
                            {group.patientName}
                          </TableCell>
                          <TableCell className="max-w-xs whitespace-normal">
                            <ul className="space-y-0.5 text-sm">
                              {group.items.map((item) => (
                                <li
                                  key={item.itemId}
                                  className="flex items-baseline justify-between gap-2"
                                >
                                  <span className="min-w-0 break-words">
                                    {item.description}
                                    {item.quantity > 1
                                      ? ` (×${item.quantity})`
                                      : ""}
                                  </span>
                                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                                    {formatCurrencyVnd(item.lineTotal)}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </TableCell>
                          <TableCell className="text-right font-semibold whitespace-nowrap tabular-nums">
                            {formatCurrencyVnd(group.totalDue)}
                          </TableCell>
                          <TableCell>
                            <StatusBadge tone={badge.tone}>
                              {badge.label}
                            </StatusBadge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-2">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setCollectError("");
                                  setPatient({
                                    patientProfileId: group.patientProfileId,
                                    fullName: group.patientName,
                                    phoneCanonical: "",
                                    dateOfBirth: "",
                                  });
                                }}
                              >
                                Xem hóa đơn
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                disabled={openingInvoiceId === group.invoiceId}
                                onClick={() =>
                                  void handleCollectInvoice(group.invoiceId)
                                }
                              >
                                {openingInvoiceId === group.invoiceId
                                  ? "Đang mở..."
                                  : "Thu tiền"}
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  : null}
              </TableBody>
            </Table>
          </TableFrame>
        </div>
      )}
      {collecting ? (
        <CounterPaymentForm
          invoice={collecting}
          title="Thu tiền tại quầy"
          description="Chọn các khoản cần thu trên hóa đơn. Số tiền do hệ thống tính từ các khoản đã chọn."
          onClose={() => setCollecting(null)}
          onPaid={(paymentId) => {
            setCollecting(null);
            setReceiptId(paymentId);
            if (patient) {
              setVersion((value) => value + 1);
            } else {
              refreshUnpaid();
            }
          }}
        />
      ) : null}
      {receiptId ? (
        <PaymentReceiptDialog
          paymentId={receiptId}
          onClose={() => setReceiptId(null)}
        />
      ) : null}
    </>
  );
}
