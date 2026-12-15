"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ChevronDown,
  FileText,
  HelpCircle,
  Phone,
  Search,
  X,
} from "lucide-react";
import { PublicBookAppointmentLink } from "@/components/brand/PublicBookAppointmentLink";
import {
  FAQ_CATEGORIES,
  FAQ_ITEMS,
  normalizeVietnamese,
  type FaqCategoryId,
} from "../faqContent";
import { clinicContact, hotlineTelHref } from "../siteNavigation";

type CategoryFilter = "all" | FaqCategoryId;

export function ClinicFaqPage() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] =
    useState<CategoryFilter>("all");
  const [openIds, setOpenIds] = useState<string[]>([FAQ_ITEMS[0].id]);

  const normalizedQuery = normalizeVietnamese(searchQuery);

  const filteredItems = useMemo(() => {
    return FAQ_ITEMS.filter((item) => {
      if (selectedCategory !== "all" && item.categoryId !== selectedCategory) {
        return false;
      }
      if (!normalizedQuery) {
        return true;
      }
      const searchable = normalizeVietnamese(
        [item.question, ...item.answer, ...(item.keywords ?? [])].join(" "),
      );
      return searchable.includes(normalizedQuery);
    });
  }, [normalizedQuery, selectedCategory]);

  const groupedSections = useMemo(() => {
    return FAQ_CATEGORIES.map((category) => ({
      category,
      items: filteredItems.filter((item) => item.categoryId === category.id),
    })).filter((group) => group.items.length > 0);
  }, [filteredItems]);

  function toggleItem(id: string) {
    setOpenIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function clearFilters() {
    setSearchQuery("");
    setSelectedCategory("all");
  }

  function handleBack() {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
      return;
    }
    router.push("/");
  }

  const hasActiveFilter = selectedCategory !== "all" || normalizedQuery !== "";

  return (
    <article className="mx-auto max-w-4xl space-y-5 sm:space-y-8">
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
            <HelpCircle aria-hidden className="size-4" />
            Trung tâm hỗ trợ bệnh nhân
          </div>
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-4xl">
          Hỏi đáp &amp; Hướng dẫn sử dụng
        </h1>
        <p className="text-sm leading-6 text-muted-foreground sm:text-base sm:leading-7">
          Hướng dẫn đặt lịch, đổi/hủy lịch, thanh toán trực tuyến và cách xử lý
          nhanh các sự cố thường gặp tại {clinicContact.clinicName}.
        </p>
      </header>

      {/* Tìm kiếm & lọc theo chủ đề */}
      <section aria-label="Tìm kiếm và lọc câu hỏi" className="space-y-4">
        <div className="relative">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <input
            aria-label="Tìm kiếm câu hỏi hoặc sự cố"
            className="h-11 w-full rounded-xl border border-input bg-card pr-10 pl-10 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-primary/20"
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Tìm theo từ khóa (ví dụ: đặt hộ, đổi lịch, hoàn tiền, OTP, payOS...)"
            type="search"
            value={searchQuery}
          />
          {searchQuery ? (
            <button
              aria-label="Xóa từ khóa tìm kiếm"
              className="absolute top-1/2 right-2.5 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              onClick={() => setSearchQuery("")}
              type="button"
            >
              <X aria-hidden className="size-4" />
            </button>
          ) : null}
        </div>

        <div
          aria-label="Lọc theo chủ đề"
          className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] sm:flex-wrap sm:overflow-visible [&::-webkit-scrollbar]:hidden"
          role="group"
        >
          <FilterChip
            active={selectedCategory === "all"}
            count={FAQ_ITEMS.length}
            label="Tất cả"
            onClick={() => setSelectedCategory("all")}
          />
          {FAQ_CATEGORIES.map((category) => {
            const count = FAQ_ITEMS.filter(
              (item) => item.categoryId === category.id,
            ).length;
            return (
              <FilterChip
                active={selectedCategory === category.id}
                count={count}
                key={category.id}
                label={category.label}
                onClick={() => setSelectedCategory(category.id)}
              />
            );
          })}
        </div>
      </section>

      {/* Danh sách câu hỏi dạng accordion phân nhóm */}
      {groupedSections.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-8 text-center">
          <p className="text-base font-semibold text-foreground">
            Không tìm thấy câu hỏi phù hợp
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            Hãy thử từ khóa ngắn hơn hoặc liên hệ trực tiếp hotline phòng khám
            để được hỗ trợ ngay.
          </p>
          {hasActiveFilter ? (
            <button
              className="mt-4 inline-flex h-10 items-center rounded-lg border border-input bg-background px-4 text-sm font-medium text-foreground transition-colors hover:border-primary hover:text-primary"
              onClick={clearFilters}
              type="button"
            >
              Xem tất cả câu hỏi
            </button>
          ) : null}
        </div>
      ) : (
        <div className="space-y-8">
          {groupedSections.map(({ category, items }) => (
            <section
              aria-labelledby={`faq-cat-${category.id}`}
              className="space-y-3 scroll-mt-24"
              id={category.id}
              key={category.id}
            >
              <div>
                <h2
                  className="text-lg font-semibold text-foreground sm:text-xl"
                  id={`faq-cat-${category.id}`}
                >
                  {category.label}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {category.description}
                </p>
              </div>

              <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-xs">
                {items.map((item) => {
                  const isOpen =
                    normalizedQuery !== "" || openIds.includes(item.id);
                  const panelId = `faq-panel-${item.id}`;
                  return (
                    <div key={item.id}>
                      <h3>
                        <button
                          aria-controls={panelId}
                          aria-expanded={isOpen}
                          className="flex w-full items-start justify-between gap-4 px-5 py-4 text-left text-base font-medium text-foreground transition-colors hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-primary"
                          onClick={() => toggleItem(item.id)}
                          type="button"
                        >
                          <span>{item.question}</span>
                          <ChevronDown
                            aria-hidden
                            className={`mt-1 size-5 shrink-0 text-muted-foreground transition-transform duration-150 ${
                              isOpen ? "rotate-180 text-primary" : ""
                            }`}
                          />
                        </button>
                      </h3>
                      {isOpen ? (
                        <div
                          className="space-y-2.5 border-t border-border/60 bg-muted/20 px-5 py-4 text-sm leading-6 text-foreground/90 sm:text-base sm:leading-7"
                          id={panelId}
                        >
                          {item.answer.map((paragraph) => (
                            <p key={paragraph}>{paragraph}</p>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Khối hỗ trợ & liên kết nhanh */}
      <aside className="flex flex-col gap-4 rounded-xl border border-primary/20 bg-primary/5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="space-y-1">
          <p className="text-base font-semibold text-foreground">
            Vẫn chưa giải quyết được vấn đề của bạn?
          </p>
          <p className="text-sm text-muted-foreground">
            Gọi hotline {clinicContact.hotline} (
            {clinicContact.openingHours.join(" · ")}) hoặc xem thêm{" "}
            <Link
              className="font-medium text-primary underline underline-offset-4 hover:text-brand-hover"
              href="/dieu-khoan"
            >
              Điều khoản phòng khám
            </Link>
            .
          </p>
        </div>
        <div className="flex flex-col gap-2.5 sm:shrink-0 sm:flex-row sm:flex-wrap sm:gap-3">
          <a
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-brand-hover sm:w-auto"
            href={hotlineTelHref(clinicContact.hotline)}
          >
            <Phone aria-hidden className="size-4" />
            Gọi {clinicContact.hotline}
          </a>
          <div className="grid grid-cols-2 gap-2.5 sm:contents">
            <Link
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg border border-input bg-card px-3 text-sm font-semibold text-foreground transition-colors hover:border-primary hover:text-primary sm:px-4"
              href="/dieu-khoan"
            >
              <FileText aria-hidden className="size-4 shrink-0" />
              Điều khoản
            </Link>
            <PublicBookAppointmentLink className="inline-flex h-11 items-center justify-center rounded-lg border border-primary/30 bg-card px-3 text-sm font-semibold text-primary transition-colors hover:bg-primary/10 sm:px-4">
              Đặt lịch khám
            </PublicBookAppointmentLink>
          </div>
        </div>
      </aside>
    </article>
  );
}

function FilterChip({
  label,
  count,
  active,
  onClick,
}: {
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      aria-pressed={active}
      className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium whitespace-nowrap transition-colors ${
        active
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-card text-foreground hover:border-primary/60 hover:text-primary"
      }`}
      onClick={onClick}
      type="button"
    >
      <span>{label}</span>
      <span
        className={`text-xs tabular-nums ${
          active ? "text-primary-foreground/85" : "text-muted-foreground"
        }`}
      >
        ({count})
      </span>
    </button>
  );
}
