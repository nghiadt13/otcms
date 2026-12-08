"use client";

import { Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useSlidingUnderline } from "@/components/shell/useSlidingUnderline";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import {
  PATIENT_MOBILE_NAV_ITEMS,
  type PatientNavGroupView,
} from "../patientNavigation";

export type PatientSiteLink = { label: string; href: string };

/** Mục đang mở: trang chủ khớp đúng "/", mục khác khớp cả trang con; neo (#) không bao giờ mở. */
function isActiveSiteLink(href: string, pathname: string | null) {
  if (!pathname || href.includes("#")) return false;
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

// Menu của khu bệnh nhân, cùng kiểu với menu trang chủ: các link trang giới thiệu (`siteLinks`,
// do layout truyền vào vì feature này không import clinic-website; mục đang mở gạch dưới 2px).
// Từ xl: hàng ngang y hệt trang chủ, chỉ có các link đó. Dưới xl: nút "Menu" mở Sheet, mỗi mục là
// một dòng cao 48px, kèm các nhóm của khu bệnh nhân (Khám bệnh, Hồ sơ) vốn không có ở hàng ngang.
// Không có nhóm lẫn link nào thì không render gì (cả nút "Menu").
export function PatientPortalNav({
  compact = false,
  groups,
  siteLinks = [],
  variant = "both",
}: {
  compact?: boolean;
  groups: PatientNavGroupView[];
  siteLinks?: PatientSiteLink[];
  variant?: "both" | "desktop" | "mobile";
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const underline = useSlidingUnderline<HTMLElement>();
  if (groups.length === 0 && siteLinks.length === 0 && variant !== "mobile")
    return null;
  const showDesktop = variant !== "mobile";
  const showMobile = variant !== "desktop";

  return (
    <>
      {showDesktop ? (
        <nav
          aria-label="Menu khu bệnh nhân"
          className={cn(
            "relative hidden h-full items-center gap-2 xl:flex",
            compact && "xl:max-2xl:gap-1 xl:max-2xl:[&_a]:px-2",
          )}
          {...underline.navProps}
        >
          {siteLinks.map((link) => {
            const active = isActiveSiteLink(link.href, pathname);
            return (
              <div className="flex h-full items-center" key={link.href}>
                <Link
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-full items-center rounded-md px-4 text-base font-medium whitespace-nowrap transition-colors duration-150 outline-none hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none",
                    active ? "text-primary" : "text-foreground/80",
                  )}
                  href={link.href}
                >
                  {link.label}
                </Link>
              </div>
            );
          })}
          {underline.indicator}
        </nav>
      ) : null}

      {showMobile ? (
        <div className="min-w-0">
          <nav
            aria-label="Điều hướng khám bệnh"
            className="grid h-full min-w-0 grid-cols-5 items-stretch gap-1 px-1"
          >
            {PATIENT_MOBILE_NAV_ITEMS.map((item) => {
              const active = isActiveSiteLink(item.href, pathname);
              return (
                <Link
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-center text-[0.68rem] font-medium leading-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 motion-reduce:transition-none",
                    active
                      ? "bg-primary/5 text-primary"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                  href={item.href}
                  key={item.href}
                >
                  <item.icon aria-hidden className="size-6 shrink-0" />
                  <span className="max-w-full truncate">{item.label}</span>
                  {active ? (
                    <span className="absolute inset-x-3 bottom-0 h-1 rounded-full bg-primary" />
                  ) : null}
                </Link>
              );
            })}
            <Sheet onOpenChange={setOpen} open={open}>
              <SheetTrigger
                render={
                  <Button
                    aria-label="Menu"
                    className="flex h-full min-w-0 flex-col gap-1 rounded-xl px-1 py-1.5 text-[0.68rem] font-medium leading-tight text-muted-foreground"
                    variant="ghost"
                  />
                }
              >
                <Menu aria-hidden className="size-6" />
                <span>Menu</span>
              </SheetTrigger>
              <SheetContent
                className="w-[min(22rem,calc(100vw-1.5rem))] gap-0"
                side="right"
              >
                <SheetHeader className="border-b px-5 py-4">
                  <SheetTitle className="text-lg">Menu</SheetTitle>
                </SheetHeader>
                <nav
                  aria-label="Danh mục khu bệnh nhân"
                  className="space-y-5 overflow-y-auto px-4 py-4"
                >
                  {groups.map(({ group, items }) => {
                    const odd = items.length % 2 === 1;
                    return (
                      <section className="space-y-2" key={group}>
                        <p className="px-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                          {group}
                        </p>
                        <ul className="grid grid-cols-2 gap-2">
                          {items.map((item, index) => {
                            const active = isActiveSiteLink(
                              item.href,
                              pathname,
                            );
                            const spanFull = odd && index === items.length - 1;
                            return (
                              <li
                                className={spanFull ? "col-span-2" : undefined}
                                key={item.href}
                              >
                                <Link
                                  aria-current={active ? "page" : undefined}
                                  className={cn(
                                    "flex min-h-14 cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none",
                                    active
                                      ? "border-primary bg-primary/10 text-primary"
                                      : "border-border bg-card text-foreground hover:border-primary/40 hover:bg-secondary/60",
                                  )}
                                  href={item.href}
                                  onClick={() => setOpen(false)}
                                >
                                  <span
                                    className={cn(
                                      "grid size-8 shrink-0 place-items-center rounded-lg",
                                      active
                                        ? "bg-primary text-primary-foreground"
                                        : "bg-secondary text-primary",
                                    )}
                                  >
                                    <item.icon aria-hidden className="size-4" />
                                  </span>
                                  <span className="min-w-0 leading-snug break-words">
                                    {item.label}
                                  </span>
                                </Link>
                              </li>
                            );
                          })}
                        </ul>
                      </section>
                    );
                  })}
                  {siteLinks.length > 0 && (
                    <section className="space-y-2 border-t pt-4">
                      <p className="px-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                        Thông tin phòng khám
                      </p>
                      <ul className="grid grid-cols-2 gap-1.5">
                        {siteLinks.map((link) => {
                          const active = isActiveSiteLink(link.href, pathname);
                          return (
                            <li key={link.href}>
                              <Link
                                aria-current={active ? "page" : undefined}
                                className={cn(
                                  "flex min-h-11 cursor-pointer items-center rounded-lg px-3 py-2 text-sm font-medium outline-none transition-colors hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/50",
                                  active
                                    ? "bg-secondary text-primary"
                                    : "text-muted-foreground hover:text-foreground",
                                )}
                                href={link.href}
                                onClick={() => setOpen(false)}
                              >
                                {link.label}
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    </section>
                  )}
                </nav>
              </SheetContent>
            </Sheet>
          </nav>
        </div>
      ) : null}
    </>
  );
}
