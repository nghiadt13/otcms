"use client";

import { useState } from "react";
import { TablePagination } from "@/components/admin/TablePagination";
import { PageHeader } from "@/components/PageHeader";
import { useActivityLogList } from "../hooks/useActivityLogList";
import { ActivityLogDetailSheet } from "./ActivityLogDetailSheet";
import { ActivityLogFilterBar } from "./ActivityLogFilterBar";
import { ActivityLogTable } from "./ActivityLogTable";

export function ActivityLogManagement() {
  const list = useActivityLogList();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  return (
    <>
      <PageHeader title="Nhật ký hoạt động" />
      <ActivityLogFilterBar
        draft={list.draft}
        onChange={list.updateDraft}
        rangeError={list.rangeError}
      />
      <ActivityLogTable
        items={list.data?.items ?? []}
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
        onView={setSelectedId}
      />
      {!list.loading && !list.error ? (
        <TablePagination
          page={list.page}
          totalPages={list.data?.totalPages ?? 0}
          totalItems={list.data?.totalItems ?? 0}
          onPageChange={list.setPage}
        />
      ) : null}
      <ActivityLogDetailSheet
        selectedId={selectedId}
        onClose={() => setSelectedId(null)}
      />
    </>
  );
}
