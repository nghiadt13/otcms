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
              <SheetContent className="w-80 gap-0" side="right">
                <SheetHeader className="border-b px-6 py-5">
                  <SheetTitle className="text-lg">Menu</SheetTitle>
                </SheetHeader>
                <nav
                  aria-label="Danh mục khu bệnh nhân"
                  className="overflow-y-auto px-3 py-3"
                >
                  {siteLinks.length > 0 && (
                    <ul className="border-b pb-2">
                      {siteLinks.map((link) => {
                        const active = isActiveSiteLink(link.href, pathname);
                        return (
                          <li key={link.href}>
                            <Link
                              aria-current={active ? "page" : undefined}
                              className={cn(
                                "flex h-12 items-center rounded-md px-3 text-base font-medium outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50",
                                active && "bg-accent text-accent-foreground",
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
                  )}
                  {groups.map(({ group, items }) => (
                    <div className="py-2" key={group}>
                      <p className="px-3 pb-1 text-sm font-medium text-muted-foreground">
                        {group}
                      </p>
                      <ul>
                        {items.map((item) => (
                          <li key={item.href}>
                            <Link
                              className="flex h-12 items-center gap-3 rounded-md px-3 text-base font-medium outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none"
                              href={item.href}
                              onClick={() => setOpen(false)}
                            >
                              <item.icon aria-hidden className="size-5" />
                              {item.label}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </nav>
              </SheetContent>
            </Sheet>
          </nav>
        </div>
      ) : null}
    </>
  );
}
