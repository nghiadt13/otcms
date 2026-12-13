import { Ban, Eye, Pencil, RotateCcw } from "lucide-react";
import { StatusBadge } from "@/components/admin/StatusBadge";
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
import { ROLE_LABELS } from "@/lib/domain/clinicRoles";
import type { StaffAccountStatus } from "../api/staffAccountApi";
import type { StaffProfileListItem } from "../types/staffProfile";
import { StaffAvatar } from "./StaffAvatar";

type StaffProfileTableProps = {
  items: StaffProfileListItem[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  /** Có bộ lọc đang bật: đổi câu trống từ "chưa có" sang "không khớp". */
  filtered: boolean;
  showPublicColumn?: boolean;
  accountStatuses?: Record<string, StaffAccountStatus>;
  onView: (id: string) => void;
  onEdit: (id: string) => void;
  onToggleAccount?: (item: StaffProfileListItem, deactivate: boolean) => void;
};

export function StaffProfileTable({
  items,
  loading,
  error,
  onRetry,
  filtered,
  showPublicColumn = true,
  accountStatuses = {},
  onView,
  onEdit,
  onToggleAccount,
}: StaffProfileTableProps) {
  const columnCount = showPublicColumn ? 7 : 6;
  const emptyText = filtered
    ? "Không có hồ sơ khớp bộ lọc. Bỏ bớt bộ lọc để xem thêm."
    : "Chưa có hồ sơ nhân viên nào. Bấm Tạo hồ sơ và chọn một tài khoản nhân viên đã có.";

  return (
    <TableFrame>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Họ tên hiển thị</TableHead>
            <TableHead>Vai trò</TableHead>
            <TableHead>Tên đăng nhập</TableHead>
            <TableHead>Liên hệ công việc</TableHead>
            {showPublicColumn ? <TableHead>Công khai</TableHead> : null}
            <TableHead>Trạng thái</TableHead>
            <TableHead className="text-right">Thao tác</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableStateRows
            colSpan={columnCount}
            loading={loading}
            error={error}
            empty={!loading && !error && items.length === 0}
            onRetry={onRetry}
            emptyText={emptyText}
          />
          {!loading && !error
            ? items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <StaffAvatar
                        name={item.displayName}
                        photoUrl={item.photoUrl}
                      />
                      <button
                        type="button"
                        className="rounded-sm text-left font-medium hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                        onClick={() => onView(item.id)}
                      >
                        {item.displayName}
                      </button>
                    </div>
                  </TableCell>
                  <TableCell>{ROLE_LABELS[item.role]}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {item.username}
                  </TableCell>
                  <TableCell>{item.workContact}</TableCell>
                  {showPublicColumn ? (
                    <TableCell>
                      {item.isPublic === null ? (
                        <StatusBadge tone="neutral">Nội bộ</StatusBadge>
                      ) : (
                        <StatusBadge
                          tone={item.isPublic ? "success" : "neutral"}
                        >
                          {item.isPublic ? "Có" : "Không"}
                        </StatusBadge>
                      )}
                    </TableCell>
                  ) : null}
                  <TableCell>
                    {item.status !== "ACTIVE" ? (
                      <StatusBadge tone="neutral">Đã gỡ</StatusBadge>
                    ) : accountStatuses[item.accountId] === "INACTIVE" ? (
                      <StatusBadge tone="neutral">Vô hiệu hóa</StatusBadge>
                    ) : (
                      <StatusBadge tone="success">Đang hoạt động</StatusBadge>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => onView(item.id)}
                      >
                        <Eye aria-hidden="true" />
                        Xem
                      </Button>
                      {item.allowedActions.includes("edit") ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => onEdit(item.id)}
                        >
                          <Pencil aria-hidden="true" />
                          Sửa
                        </Button>
                      ) : null}
                      {onToggleAccount && item.status === "ACTIVE" ? (
                        accountStatuses[item.accountId] === "INACTIVE" ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => onToggleAccount(item, false)}
                          >
                            <RotateCcw aria-hidden="true" />
                            Kích hoạt lại
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                            onClick={() => onToggleAccount(item, true)}
                          >
                            <Ban aria-hidden="true" />
                            Vô hiệu hóa
                          </Button>
                        )
                      ) : null}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            : null}
        </TableBody>
      </Table>
    </TableFrame>
  );
}
