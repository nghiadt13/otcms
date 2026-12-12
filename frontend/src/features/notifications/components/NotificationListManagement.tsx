"use client";

import { BellOff, CheckCheck, ChevronRight, Clock3 } from "lucide-react";
import { useState } from "react";
import { FilterBar } from "@/components/admin/FilterBar";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { TableFrame } from "@/components/admin/TableFrame";
import { TablePagination } from "@/components/admin/TablePagination";
import { TableStateRows } from "@/components/admin/TableStateRows";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
  TableCell,
} from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { formatDateTime } from "@/lib/format/formatDate";
import { notifyError, notifySuccess } from "@/lib/messages/notify";
import { cn } from "@/lib/utils";
import { markAllNotificationsRead } from "../api/notificationApi";
import { useNotificationList } from "../hooks/useNotificationList";
import {
  emitNotificationsChanged,
  useUnreadNotificationCount,
} from "../hooks/useUnreadNotificationCount";
import type { NotificationItem } from "../types/notification";
import { NotificationDetailSheet } from "./NotificationDetailSheet";
import {
  adminRecordHref,
  type NotificationRecordHrefResolver,
} from "../utils/notificationRecordLinks";

type ViewFilter = "all" | "unread";

/** Trang /admin/notifications: hộp thư thông báo cá nhân của Admin (UC63). */
export function NotificationListManagement({
  resolveRecordHref = adminRecordHref,
  variant = "default",
}: {
  resolveRecordHref?: NotificationRecordHrefResolver;
  variant?: "default" | "doctor";
} = {}) {
  const doctorView = variant === "doctor";
  const list = useNotificationList();
  const {
    data,
    loading,
    error,
    filters,
    setFilters,
    page,
    setPage,
    reload,
    replaceItem,
  } = list;
  const unreadCount = useUnreadNotificationCount();
  const [selected, setSelected] = useState<NotificationItem | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);

  const view: ViewFilter = filters.unread ? "unread" : "all";
  const items = data?.items ?? [];

  function openItem(item: NotificationItem) {
    setSelected(item);
    setSheetOpen(true);
  }

  function handleSheetOpenChange(open: boolean) {
    setSheetOpen(open);
    // Đang lọc Chưa đọc: dòng vừa đọc rời danh sách khi đóng Sheet.
    if (!open && filters.unread) reload();
  }

  function handleMarkedRead(updated: NotificationItem) {
    setSelected(updated);
    replaceItem((entry) => entry.id === updated.id, updated);
  }

  async function handleMarkAll() {
    setMarkingAll(true);
    try {
      await markAllNotificationsRead();
      notifySuccess("Đã đánh dấu tất cả thông báo là đã đọc.");
      emitNotificationsChanged();
      reload();
    } catch (err) {
      notifyError(err);
    } finally {
      setMarkingAll(false);
    }
  }

  const emptyText =
    view === "unread"
      ? "Bạn đã đọc hết thông báo."
      : "Bạn chưa có thông báo nào.";
  const EmptyIcon = view === "unread" ? CheckCheck : BellOff;
  const markAllButton =
    unreadCount > 0 ? (
      <Button
        variant={doctorView ? "default" : "outline"}
        className={doctorView ? "h-10" : undefined}
        disabled={markingAll}
        onClick={() => void handleMarkAll()}
      >
        {doctorView ? <CheckCheck aria-hidden /> : null}
        {markingAll ? "Đang lưu..." : "Đánh dấu tất cả đã đọc"}
      </Button>
    ) : null;
  const filterToggle = (
    <ToggleGroup
      variant="outline"
      spacing={0}
      aria-label="Lọc thông báo"
      value={[view]}
      onValueChange={(next) => {
        const value = next[0] as ViewFilter | undefined;
        if (value)
          setFilters({ unread: value === "unread" ? true : undefined });
      }}
    >
      <ToggleGroupItem
        value="all"
        className={
          doctorView
            ? "h-10 aria-pressed:bg-primary/10 aria-pressed:text-primary"
            : undefined
        }
      >
        Tất cả
      </ToggleGroupItem>
      <ToggleGroupItem
        value="unread"
        className={
          doctorView
            ? "h-10 aria-pressed:bg-primary/10 aria-pressed:text-primary"
            : undefined
        }
      >
        Chưa đọc
      </ToggleGroupItem>
    </ToggleGroup>
  );

  return (
    <div className={doctorView ? "@container min-w-0" : undefined}>
      <PageHeader
        title="Hộp thư thông báo"
        description="Thông báo do hệ thống gửi cho bạn."
        actions={doctorView ? undefined : markAllButton}
      />
      {doctorView ? (
        <>
          <section
            aria-label="Bộ lọc thông báo"
            className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4"
          >
            <div className="flex flex-wrap items-center gap-3">
              {filterToggle}
              <p aria-live="polite" className="text-sm text-muted-foreground">
                <strong className="font-semibold text-primary tabular-nums">
                  {unreadCount}
                </strong>{" "}
                chưa đọc
              </p>
            </div>
            {markAllButton}
          </section>
          {loading ? (
            <div
              role="status"
              aria-label="Đang tải thông báo"
              className="space-y-3"
            >
              {[0, 1, 2].map((index) => (
                <div
                  key={index}
                  className="flex flex-wrap justify-between gap-3 rounded-xl border bg-card p-4"
                >
                  <Skeleton className="h-5 w-64 max-w-full" />
                  <Skeleton className="h-5 w-32 max-w-full" />
                </div>
              ))}
            </div>
          ) : error ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-card p-4"
            >
              <p className="text-sm text-destructive">{error}</p>
              <Button variant="outline" onClick={reload}>
                Thử lại
              </Button>
            </div>
          ) : items.length === 0 ? (
            <div
              role="status"
              className="flex items-center gap-3 rounded-xl border bg-card p-4"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/5 text-primary">
                <EmptyIcon aria-hidden className="size-5" />
              </span>
              <p className="text-sm font-medium">{emptyText}</p>
            </div>
          ) : (
            <ul aria-label="Danh sách thông báo" className="space-y-3">
              {items.map((item) => (
                <li key={item.id}>
                  <Button
                    variant="outline"
                    className={cn(
                      "grid h-auto w-full grid-cols-[minmax(0,1fr)_auto] justify-stretch gap-x-3 gap-y-2 rounded-xl bg-card p-4 text-left whitespace-normal hover:border-primary/30 hover:bg-primary/5 motion-reduce:transition-none @2xl:grid-cols-[minmax(0,1fr)_auto_auto]",
                      !item.read && "border-primary/20 bg-primary/5",
                    )}
                    onClick={() => openItem(item)}
                  >
                    <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                      <span
                        className={cn(
                          "min-w-0 text-base wrap-anywhere",
                          !item.read && "font-semibold",
                        )}
                      >
                        {item.title}
                      </span>
                      {!item.read ? (
                        <StatusBadge tone="info">Chưa đọc</StatusBadge>
                      ) : null}
                    </span>
                    <time
                      dateTime={item.createdAt}
                      className="col-start-1 row-start-2 flex items-center gap-2 text-sm font-normal text-muted-foreground tabular-nums @2xl:col-start-auto @2xl:row-start-auto"
                    >
                      <Clock3 aria-hidden className="size-4 text-primary" />
                      {formatDateTime(item.createdAt)}
                    </time>
                    <ChevronRight
                      aria-hidden
                      className="col-start-2 row-start-1 text-primary @2xl:col-start-auto @2xl:row-start-auto"
                    />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <>
          <FilterBar>{filterToggle}</FilterBar>
          <TableFrame>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Thông báo</TableHead>
                  <TableHead className="w-44 text-right">Thời gian</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableStateRows
                  colSpan={2}
                  loading={loading}
                  error={error}
                  empty={items.length === 0}
                  onRetry={reload}
                  emptyText={emptyText}
                />
                {!loading && !error
                  ? items.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="whitespace-normal">
                          <div className="flex flex-wrap items-center gap-2">
                            {!item.read ? (
                              <StatusBadge tone="info">Chưa đọc</StatusBadge>
                            ) : null}
                            <Button
                              variant="link"
                              className={cn(
                                "h-auto p-0 text-left whitespace-normal text-foreground",
                                !item.read && "font-semibold",
                              )}
                              onClick={() => openItem(item)}
                            >
                              {item.title}
                            </Button>
                          </div>
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap tabular-nums">
                          <time dateTime={item.createdAt}>
                            {formatDateTime(item.createdAt)}
                          </time>
                        </TableCell>
                      </TableRow>
                    ))
                  : null}
              </TableBody>
            </Table>
          </TableFrame>
        </>
      )}
      {data && !error ? (
        <TablePagination
          page={page}
          totalPages={data.totalPages}
          totalItems={data.totalItems}
          onPageChange={setPage}
        />
      ) : null}
      <NotificationDetailSheet
        item={selected}
        open={sheetOpen}
        onOpenChange={handleSheetOpenChange}
        onMarkedRead={handleMarkedRead}
        resolveRecordHref={resolveRecordHref}
      />
    </div>
  );
}
