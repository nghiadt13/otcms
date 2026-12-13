"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { publicButtonClass } from "@/components/brand/publicButtonStyles";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrencyVnd } from "@/lib/format/formatCurrencyVnd";
import { messageFromError } from "@/lib/messages/appMessages";
import { PATIENT_ROUTES } from "@/lib/routes/patientRoutes";
import {
  listMyBillingInvoices,
  type BillingInvoice,
} from "../../api/payOsPaymentApi";
import { PaymentErrorBlock } from "./PaymentErrorBlock";

// Hóa đơn còn phải trả (gồm cả chỉ định bác sĩ vừa thêm), đặt đầu trang Lịch sử thanh toán để bệnh nhân
// vào mục Thanh toán là thấy ngay khoản cần trả. Không có khoản nào thì không hiện gì; lỗi tải thì báo lỗi + nút Thử lại.
const PAGE_SIZE = 20;

function issuedDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ""
    : new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium" }).format(date);
}

function isUnpaid(invoice: BillingInvoice): boolean {
  return invoice.status === "OPEN" && invoice.outstandingBalance > 0;
}

export function UnpaidInvoicesSection() {
  const [invoices, setInvoices] = useState<BillingInvoice[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retryVersion, setRetryVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const load = () => {
      listMyBillingInvoices(0, PAGE_SIZE, controller.signal)
        .then((response) => {
          if (!controller.signal.aborted) {
            setError(null);
            setInvoices(response.items.filter(isUnpaid));
          }
        })
        .catch((cause) => {
          if (!controller.signal.aborted) {
            setError(messageFromError(cause));
          }
        });
    };
    const refreshOnVisible = () => {
      if (document.visibilityState === "visible") load();
    };
    load();
    document.addEventListener("visibilitychange", refreshOnVisible);
    return () => {
      controller.abort();
      document.removeEventListener("visibilitychange", refreshOnVisible);
    };
  }, [retryVersion]);

  if (error) {
    return (
      <section aria-labelledby="unpaid-invoices-heading" className="space-y-3">
        <h2 className="text-lg font-semibold" id="unpaid-invoices-heading">
          Cần thanh toán
        </h2>
        <PaymentErrorBlock
          message={error}
          onRetry={() => {
            setError(null);
            setInvoices(null);
            setRetryVersion((version) => version + 1);
          }}
        />
      </section>
    );
  }
  if (invoices === null)
    return <Skeleton aria-busy="true" className="h-24 w-full rounded-xl" />;
  if (invoices.length === 0) return null;

  return (
    <section aria-labelledby="unpaid-invoices-heading" className="space-y-3">
      <h2 className="text-lg font-semibold" id="unpaid-invoices-heading">
        Cần thanh toán
      </h2>
      <ul className="divide-y overflow-hidden rounded-xl border border-border bg-card shadow-xs">
        {invoices.map((invoice) => (
          <li
            className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
            key={invoice.id}
          >
            <div className="space-y-1">
              <h3 className="font-semibold">Hóa đơn {invoice.invoiceNumber}</h3>
              <p className="text-sm text-muted-foreground">
                {invoice.appointmentId ? "Lịch khám" : "Lượt khám"}
                {issuedDate(invoice.issuedAt)
                  ? ` · ${issuedDate(invoice.issuedAt)}`
                  : ""}
              </p>
              <p className="text-base">
                Còn phải thanh toán:{" "}
                <span className="font-semibold tabular-nums">
                  {formatCurrencyVnd(invoice.outstandingBalance)}
                </span>
              </p>
            </div>
            <Link
              className={publicButtonClass("primary")}
              href={PATIENT_ROUTES.payInvoice(invoice.id)}
            >
              Thanh toán
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
