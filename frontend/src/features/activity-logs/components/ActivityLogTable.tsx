"use client";

import { Eye } from "lucide-react";
import { Fragment } from "react";
import { TableFrame } from "@/components/admin/TableFrame";
import { TableStateRows } from "@/components/admin/TableStateRows";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateTime } from "@/lib/format/formatDate";
import { groupActivityByDay } from "../labels/activityDayGroups";
import {
  activityCategory,
  formatActivityAction,
  formatActivityReason,
  formatActorRole,
  formatRecordType,
} from "../labels/activityLabels";
import type { ActivityLogItem } from "../types/activityLog";

type ActivityLogTableProps = {
  items: ActivityLogItem[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onView: (id: string) => void;
};

const COLUMN_COUNT = 6;

export function ActivityLogTable({
  items,
  loading,
  error,
  onRetry,
  onView,
}: ActivityLogTableProps) {
  const groups = !loading && !error ? groupActivityByDay(items) : [];
  return (
    <TableFrame>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-24">Giờ</TableHead>
            <TableHead>Người thực hiện</TableHead>
            <TableHead>Hành động</TableHead>
            <TableHead>Bản ghi</TableHead>
            <TableHead>Lý do</TableHead>
            <TableHead className="w-24 text-right">
              <span className="sr-only">Chi tiết</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableStateRows
            colSpan={COLUMN_COUNT}
            loading={loading}
            error={error}
            onRetry={onRetry}
            empty={!loading && !error && items.length === 0}
            emptyText={
              <>
                <p>Không có hoạt động khớp bộ lọc.</p>
                <p className="mt-1">
                  Thử mở rộng khoảng thời gian hoặc bỏ bớt bộ lọc.
                </p>
              </>
            }
          />
          {groups.map((group) => (
            <Fragment key={group.key}>
              <TableRow className="bg-muted/50 hover:bg-muted/50">
                <TableCell
                  colSpan={COLUMN_COUNT}
                  className="py-1.5 text-xs font-semibold text-muted-foreground"
                >
                  {group.label}
                  <span className="font-normal">
                    {" · "}
                    {group.items.length} hoạt động
                  </span>
                </TableCell>
              </TableRow>
              {group.items.map((log) => (
                <ActivityRow key={log.id} log={log} onView={onView} />
              ))}
            </Fragment>
          ))}
        </TableBody>
      </Table>
    </TableFrame>
  );
}

function ActivityRow({
  log,
  onView,
}: {
  log: ActivityLogItem;
  onView: (id: string) => void;
}) {
  const category = activityCategory(log.category);
  const CategoryIcon = category.icon;
  const reason = formatActivityReason(log.reason);
  const canView = log.allowedActions.includes("view");
  const time = formatDateTime(log.occurredAt, { seconds: true });
  return (
    <TableRow
      className={canView ? "cursor-pointer" : undefined}
      onClick={canView ? () => onView(log.id) : undefined}
    >
      <TableCell className="align-top whitespace-nowrap text-muted-foreground tabular-nums">
        {time.split(" ")[1]}
      </TableCell>
      <TableCell className="align-top">
        <div className="font-medium">{log.actorUsername}</div>
        <div className="text-xs text-muted-foreground">
          {formatActorRole(log.actorRole)}
        </div>
      </TableCell>
      <TableCell className="align-top">
        <div className="flex items-start gap-2.5">
          <span
            aria-hidden
            className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-secondary text-secondary-foreground"
          >
            <CategoryIcon className="size-4" />
          </span>
          <div className="min-w-0">
            <div className="font-medium">{formatActivityAction(log)}</div>
            <div className="text-xs text-muted-foreground">
              {category.label}
            </div>
          </div>
        </div>
      </TableCell>
      <TableCell className="max-w-72 align-top whitespace-normal">
        <div className="font-medium break-words">{log.recordLabel || "—"}</div>
        <div className="text-xs text-muted-foreground">
          {formatRecordType(log.recordType)}
        </div>
      </TableCell>
      <TableCell className="max-w-64 align-top whitespace-normal">
        {reason ? (
          <span className="line-clamp-2" title={reason}>
            {reason}
          </span>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </TableCell>
      <TableCell className="text-right align-top">
        {canView ? (
          <Button
            variant="outline"
            size="sm"
            aria-label={`Xem chi tiết hoạt động lúc ${time}`}
            onClick={(event) => {
              event.stopPropagation();
              onView(log.id);
            }}
          >
            <Eye />
            Xem
          </Button>
        ) : null}
      </TableCell>
    </TableRow>
  );
}
