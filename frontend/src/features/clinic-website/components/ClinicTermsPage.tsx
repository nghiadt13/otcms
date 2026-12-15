"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ArrowLeft,
  CalendarCheck2,
  CalendarSync,
  CheckCircle2,
  CreditCard,
  HelpCircle,
  Info,
  Lock,
  Phone,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { clinicContact, hotlineTelHref } from "../siteNavigation";
import {
  TERMS_HIGHLIGHTS,
  TERMS_SECTIONS,
  type TermsSectionId,
} from "../termsContent";

const SECTION_ICONS: Record<TermsSectionId, LucideIcon> = {
  "dat-lich": CalendarCheck2,
  "doi-lich": CalendarSync,
  "huy-hoan-tien": RotateCcw,
  "thanh-toan": CreditCard,
  "bao-mat": Lock,
};

export function ClinicTermsPage() {
  const router = useRouter();
  const [activeSectionId, setActiveSectionId] =
    useState<TermsSectionId>("dat-lich");

  function handleSelectSection(sectionId: TermsSectionId) {
    setActiveSectionId(sectionId);
  }

  function handleBack() {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
      return;
    }
    router.push("/");
  }

  return (
    <article className="mx-auto max-w-6xl space-y-5 sm:space-y-8">
      {/* Tiêu đề trang */}
      <header className="space-y-2.5 border-b border-border pb-4 sm:space-y-3 sm:pb-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground transition-colors duration-150 hover:border-primary/60 hover:text-primary focus-visible:outline-2 focus-visible:outline-primary motion-reduce:transition-none"
            onClick={handleBack}
            type="button"
          >
            <ArrowLeft aria-hidden className="size-4" />
            Quay lại
          </button>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary sm:text-sm">
            <ShieldCheck aria-hidden className="size-4" />
            Quy định &amp; Chính sách
          </div>
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-4xl">
          Điều khoản phòng khám
        </h1>
        <p className="max-w-3xl text-sm leading-6 text-muted-foreground sm:text-base sm:leading-7">
          Các quy định chung về đặt lịch, đổi lịch, hủy lịch, thanh toán và hoàn
          phí tại {clinicContact.clinicName}. Chọn nhanh mục bạn quan tâm bên
          dưới để tra cứu thuận tiện.
        </p>
      </header>

      {/* Tóm tắt nhanh các mốc quan trọng — 2x2 gọn gàng trên mobile, 4 cột trên desktop */}
      <section aria-label="Tóm tắt các mốc quan trọng">
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
          {TERMS_HIGHLIGHTS.map((item) => (
            <a
              className="group flex flex-col rounded-xl border border-border bg-card p-3 shadow-xs transition-colors duration-150 hover:border-primary/60 focus-visible:outline-2 focus-visible:outline-primary motion-reduce:transition-none sm:p-4"
              href={`#${item.sectionId}`}
              key={item.label}
              onClick={() => handleSelectSection(item.sectionId)}
            >
              <p className="text-base font-bold tracking-tight text-primary tabular-nums sm:text-xl">
                {item.value}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-foreground group-hover:text-primary sm:mt-1 sm:text-sm">
                {item.label}
              </p>
              <p className="mt-1 text-xs leading-4 text-muted-foreground sm:leading-5">
                {item.hint}
              </p>
            </a>
          ))}
        </div>
      </section>

      {/* Thanh mục lục cuộn ngang gọn 1 hàng trên mobile / tablet */}
      <nav
        aria-label="Mục lục điều khoản"
        className="-mx-4 border-y border-border/70 bg-background/95 px-4 py-2.5 backdrop-blur-xs lg:hidden"
      >
        <div className="flex gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {TERMS_SECTIONS.map((section) => {
            const isActive = activeSectionId === section.id;
            return (
              <a
                aria-current={isActive ? "location" : undefined}
                className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium whitespace-nowrap transition-colors duration-150 motion-reduce:transition-none ${
                  isActive
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-foreground hover:border-primary/60 hover:text-primary"
                }`}
                href={`#${section.id}`}
                key={section.id}
                onClick={() => handleSelectSection(section.id)}
              >
                <span className="text-xs opacity-80 tabular-nums">
                  {section.number}
                </span>
                <span>{section.shortLabel}</span>
              </a>
            );
          })}
        </div>
      </nav>

      {/* Bố cục 2 cột trên desktop: Mục lục cố định bên trái + Nội dung điều khoản bên phải */}
      <div className="grid gap-8 lg:grid-cols-[260px_minmax(0,1fr)] lg:items-start">
        <aside className="hidden lg:sticky lg:top-24 lg:block">
          <nav
            aria-label="Mục lục điều khoản trên máy tính"
            className="rounded-xl border border-border bg-card p-3 shadow-xs"
          >
            <p className="px-3 py-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              Mục lục điều khoản
            </p>
            <ul className="mt-1 space-y-1">
              {TERMS_SECTIONS.map((section) => {
                const Icon = SECTION_ICONS[section.id];
                const isActive = activeSectionId === section.id;
                return (
                  <li key={section.id}>
                    <a
                      aria-current={isActive ? "location" : undefined}
                      className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-primary motion-reduce:transition-none ${
                        isActive
                          ? "bg-primary/10 text-primary"
                          : "text-foreground/85 hover:bg-muted/60 hover:text-foreground"
                      }`}
                      href={`#${section.id}`}
                      onClick={() => handleSelectSection(section.id)}
                    >
                      <Icon
                        aria-hidden
                        className={`size-4 shrink-0 ${
                          isActive ? "text-primary" : "text-muted-foreground"
                        }`}
                      />
                      <span className="flex-1">{section.shortLabel}</span>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {section.number}
                      </span>
                    </a>
                  </li>
                );
              })}
            </ul>

            <div className="mt-3 border-t border-border pt-3">
              <Link
                className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-primary transition-colors hover:bg-primary/10"
                href="/hoi-dap"
              >
                <HelpCircle aria-hidden className="size-4 shrink-0" />
                <span>Xem Hỏi đáp &amp; Hướng dẫn</span>
              </Link>
            </div>
          </nav>
        </aside>

        {/* Nội dung chi tiết từng mục */}
        <div className="space-y-4 sm:space-y-6">
          {TERMS_SECTIONS.map((section) => {
            const Icon = SECTION_ICONS[section.id];
            return (
              <section
                aria-labelledby={`terms-heading-${section.id}`}
                className="scroll-mt-28 overflow-hidden rounded-xl border border-border bg-card shadow-xs sm:scroll-mt-24"
                id={section.id}
                key={section.id}
              >
                <div className="flex items-start gap-3 border-b border-border/70 bg-muted/25 px-4 py-3.5 sm:gap-3.5 sm:px-6 sm:py-5">
                  <div className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary sm:size-10">
                    <Icon aria-hidden className="size-4 sm:size-5" />
                  </div>
                  <div className="min-w-0 space-y-0.5 sm:space-y-1">
                    <p className="text-xs font-semibold tracking-wide text-primary uppercase tabular-nums">
                      Mục {section.number}
                    </p>
                    <h2
                      className="text-base font-semibold text-foreground sm:text-xl"
                      id={`terms-heading-${section.id}`}
                    >
                      {section.title}
                    </h2>
                    <p className="text-xs leading-5 text-muted-foreground sm:text-sm sm:leading-6">
                      {section.summary}
                    </p>
                  </div>
                </div>

                <div className="space-y-3.5 p-4 sm:space-y-4 sm:p-6">
                  <ul className="space-y-3.5 sm:space-y-4">
                    {section.points.map((point) => (
                      <li
                        className="flex items-start gap-2.5 sm:gap-3"
                        key={point.lead}
                      >
                        <CheckCircle2
                          aria-hidden
                          className="mt-1 size-4 shrink-0 text-primary"
                        />
                        <div className="space-y-1 text-sm leading-6 text-foreground/90 sm:text-base sm:leading-7">
                          <p className="font-semibold text-foreground">
                            {point.lead}
                          </p>
                          <p className="text-sm leading-6 text-muted-foreground sm:text-base sm:leading-7">
                            {point.detail}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>

                  {section.callout ? (
                    <div className="flex items-start gap-2.5 rounded-lg border border-primary/20 bg-primary/5 p-3.5 sm:gap-3 sm:p-4">
                      <Info
                        aria-hidden
                        className="mt-0.5 size-4 shrink-0 text-primary"
                      />
                      <div className="space-y-1 text-sm leading-6">
                        <p className="font-semibold text-foreground">
                          {section.callout.title}
                        </p>
                        <p className="text-foreground/85">
                          {section.callout.body}
                        </p>
                      </div>
                    </div>
                  ) : null}
                </div>
              </section>
            );
          })}

          {/* Khối hỗ trợ cuối trang */}
          <aside className="flex flex-col gap-4 rounded-xl border border-primary/20 bg-primary/5 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div className="space-y-1">
              <p className="text-base font-semibold text-foreground">
                Cần hỗ trợ thêm về lịch hẹn hoặc hoàn tiền?
              </p>
              <p className="text-sm leading-6 text-muted-foreground">
                Liên hệ hotline {clinicContact.hotline} (
                {clinicContact.openingHours.join(" · ")}) hoặc email{" "}
                {clinicContact.email}.
              </p>
            </div>
            <div className="flex flex-col gap-2.5 sm:shrink-0 sm:flex-row sm:flex-wrap sm:gap-3">
              <a
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors duration-150 hover:bg-brand-hover motion-reduce:transition-none sm:w-auto"
                href={hotlineTelHref(clinicContact.hotline)}
              >
                <Phone aria-hidden className="size-4" />
                Gọi {clinicContact.hotline}
              </a>
              <div className="grid grid-cols-2 gap-2.5 sm:contents">
                <Link
                  className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg border border-input bg-card px-3 text-sm font-semibold text-foreground transition-colors duration-150 hover:border-primary hover:text-primary motion-reduce:transition-none sm:px-4"
                  href="/hoi-dap"
                >
                  <HelpCircle aria-hidden className="size-4 shrink-0" />
                  <span className="truncate">Hỏi đáp &amp; Hướng dẫn</span>
                </Link>
                <Link
                  className="inline-flex h-11 items-center justify-center rounded-lg border border-input bg-card px-3 text-sm font-semibold text-foreground transition-colors duration-150 hover:border-primary hover:text-primary motion-reduce:transition-none sm:px-4"
                  href="/"
                >
                  Về trang chủ
                </Link>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </article>
  );
}
