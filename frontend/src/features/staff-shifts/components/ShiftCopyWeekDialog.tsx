"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { addDays } from "@/lib/format/formatDate";
import { notifyError, notifySuccess } from "@/lib/messages/notify";
import { copyShiftWeek, listShifts } from "../api/shiftApi";
import {
  listShiftTemplates,
  type ShiftTemplate,
} from "../api/shiftTemplateApi";
import { SHIFT_MAX_DAYS_AHEAD } from "../schema/shiftFieldRules";
import type { Shift } from "../types/shift";
import { dayMonthYear, startOfWeek } from "../utils/shiftWeekRange";
import {
  previewShiftBatch,
  type ShiftBatchProposal,
} from "../utils/shiftBatchPreview";
import {
  copyProposal,
  invalidCustomStaffCopy,
} from "../utils/shiftCopyWeekPreview";

type ShiftCopyWeekDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sourceWeekStart: string;
  today: string;
  onSaved: (targetWeekStart: string) => void;
};

function weekEnd(weekStart: string) {
  return addDays(weekStart, 6);
}

export function ShiftCopyWeekDialog({
  open,
  onOpenChange,
  sourceWeekStart,
  today,
  onSaved,
}: ShiftCopyWeekDialogProps) {
  const [targetWeekStart, setTargetWeekStart] = useState(() =>
    addDays(sourceWeekStart, 7),
  );
  const [sourceShifts, setSourceShifts] = useState<Shift[]>([]);
  const [targetShifts, setTargetShifts] = useState<Shift[]>([]);
  const [templates, setTemplates] = useState<ShiftTemplate[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!open) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset the target each time the source week changes
    setTargetWeekStart(addDays(sourceWeekStart, 7));
  }, [open, sourceWeekStart]);

  useEffect(() => {
    if (!open || !targetWeekStart) return;
    const controller = new AbortController();
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load source and target previews when the dialog opens
    setLoading(true);
    setLoadError(null);
    Promise.all([
      listShifts(
        { from: addDays(sourceWeekStart, -1), to: addDays(sourceWeekStart, 7) },
        controller.signal,
      ),
      listShifts(
        { from: addDays(targetWeekStart, -1), to: addDays(targetWeekStart, 7) },
        controller.signal,
      ),
      listShiftTemplates(),
    ])
      .then(([source, target, configuredTemplates]) => {
        if (cancelled || controller.signal.aborted) return;
        const originCounts = new Map<string, number>();
        for (const shift of source.items) {
          const origin = shift.originShiftId ?? shift.id;
          originCounts.set(origin, (originCounts.get(origin) ?? 0) + 1);
        }
        setSourceShifts(
          source.items
            .map((shift) => ({
              ...shift,
              segmented:
                shift.segmented ||
                Boolean(
                  shift.originShiftId && shift.originShiftId !== shift.id,
                ) ||
                (originCounts.get(shift.originShiftId ?? shift.id) ?? 0) > 1,
            }))
            .filter(
              (shift) =>
                shift.segmentStatus !== "CANCELLED" &&
                shift.date >= sourceWeekStart &&
                shift.date <= weekEnd(sourceWeekStart),
            ),
        );
        setTargetShifts(
          target.items.filter((shift) => shift.segmentStatus !== "CANCELLED"),
        );
        setTemplates(configuredTemplates.items);
      })
      .catch(() => {
        if (!cancelled && !controller.signal.aborted)
          setLoadError(
            "Không tải được lịch nguồn hoặc lịch tuần đích để xem trước.",
          );
      })
      .finally(() => {
        if (!cancelled && !controller.signal.aborted) setLoading(false);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [open, reloadToken, sourceWeekStart, targetWeekStart]);

  const templateById = useMemo(
    () => new Map(templates.map((template) => [template.id, template])),
    [templates],
  );
  const inactiveTemplateShifts = sourceShifts.filter(
    (shift) =>
      shift.templateId &&
      !shift.segmented &&
      !templateById.get(shift.templateId)?.active,
  );
  const unsupportedOvernightShifts = sourceShifts.filter(
    (shift) =>
      (!shift.templateId || shift.segmented) &&
      shift.endTime <= shift.startTime &&
      shift.role !== "ORTHOPEDIC_DOCTOR",
  );
  const invalidCustomShifts = sourceShifts.filter(invalidCustomStaffCopy);
  const proposals = useMemo<ShiftBatchProposal[]>(
    () =>
      sourceShifts.flatMap((shift) => {
        const dayOffset = Math.round(
          (Date.parse(`${shift.date}T00:00:00Z`) -
            Date.parse(`${sourceWeekStart}T00:00:00Z`)) /
            86_400_000,
        );
        if (dayOffset < 0 || dayOffset > 6) return [];
        const template = shift.templateId
          ? templateById.get(shift.templateId)
          : undefined;
        return [copyProposal(shift, targetWeekStart, dayOffset, template)];
      }),
    [sourceShifts, sourceWeekStart, targetWeekStart, templateById],
  );

  const preview = useMemo(
    () => previewShiftBatch(proposals, targetShifts),
    [proposals, targetShifts],
  );
  const maximumDate = addDays(today, SHIFT_MAX_DAYS_AHEAD);
  const mondayTarget = startOfWeek(targetWeekStart) === targetWeekStart;
  const targetDateValid =
    targetWeekStart >= today &&
    targetWeekStart <= maximumDate &&
    proposals.every(
      (proposal) => proposal.date >= today && proposal.date <= maximumDate,
    );

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      loading ||
      loadError ||
      proposals.length === 0 ||
      !mondayTarget ||
      !targetDateValid ||
      preview.conflictCount > 0 ||
      inactiveTemplateShifts.length > 0 ||
      invalidCustomShifts.length > 0 ||
      unsupportedOvernightShifts.length > 0
    )
      return;
    setSaving(true);
    try {
      const result = await copyShiftWeek(sourceWeekStart, targetWeekStart);
      notifySuccess(
        `Đã tạo ${result.createdCount} ca; bỏ qua ${result.duplicateCount} ca trùng.`,
      );
      onOpenChange(false);
      onSaved(targetWeekStart);
    } catch (error) {
      notifyError(error);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Sao chép lịch tuần</DialogTitle>
          <DialogDescription>
            Sao chép các ca trong tuần nguồn sang cùng thứ của tuần đích. Mẫu ca
            được áp dụng theo cấu hình hiện hành; ca cũ giữ nguyên.
          </DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={submit}>
          <p className="text-sm">
            Tuần nguồn:{" "}
            <strong>
              {dayMonthYear(sourceWeekStart)} –{" "}
              {dayMonthYear(weekEnd(sourceWeekStart))}
            </strong>
          </p>
          <div className="grid gap-1.5">
            <Label htmlFor="copy-week-target">
              Tuần đích bắt đầu từ thứ Hai
            </Label>
            <Input
              id="copy-week-target"
              type="date"
              required
              value={targetWeekStart}
              disabled={saving}
              onChange={(event) => {
                if (event.target.value)
                  setTargetWeekStart(startOfWeek(event.target.value));
              }}
            />
          </div>
          {loading ? (
            <p role="status" className="text-sm text-muted-foreground">
              Đang tải lịch để xem trước…
            </p>
          ) : null}
          {loadError ? (
            <p role="alert" className="text-sm text-destructive">
              {loadError}{" "}
              <button
                type="button"
                className="underline"
                onClick={() => setReloadToken((value) => value + 1)}
              >
                Thử lại
              </button>
            </p>
          ) : null}
          {!loading && !loadError ? (
            <div
              className="rounded-md border bg-muted/30 p-3 text-sm"
              aria-live="polite"
            >
              {sourceShifts.length === 0 ? (
                <p>Tuần nguồn chưa có ca để sao chép.</p>
              ) : (
                <p>
                  Sẽ sao chép {proposals.length} ca sang{" "}
                  {dayMonthYear(targetWeekStart)} –{" "}
                  {dayMonthYear(weekEnd(targetWeekStart))}.
                </p>
              )}
              <p className="mt-1 text-muted-foreground">
                {preview.duplicateCount} ca trùng sẽ được bỏ qua;{" "}
                {preview.conflictCount} xung đột.
              </p>
              {preview.conflictCount > 0 ? (
                <p role="alert" className="mt-1 text-destructive">
                  Lịch đích có ca trùng nhân viên hoặc phòng. Hãy chọn tuần
                  khác.
                </p>
              ) : null}
              {inactiveTemplateShifts.length > 0 ? (
                <p role="alert" className="mt-1 text-destructive">
                  Một số ca nguồn dùng mẫu đã ngừng; không thể sao chép chúng.
                </p>
              ) : null}
              {unsupportedOvernightShifts.length > 0 ? (
                <p role="alert" className="mt-1 text-destructive">
                  Ca tùy chỉnh qua đêm của nhân viên không thể sao chép; hãy đổi
                  thành ca trong ngày hoặc gắn mẫu ca.
                </p>
              ) : null}
              {invalidCustomShifts.length > 0 ? (
                <p role="alert" className="mt-1 text-destructive">
                  Một số đoạn ca nhân viên không hợp lệ để sao chép: giờ phải
                  theo bước 15 phút, không có giây và dài từ 30 phút đến 12 giờ
                  trong cùng ngày.
                </p>
              ) : null}
              {!targetDateValid ? (
                <p role="alert" className="mt-1 text-destructive">
                  Tuần đích và các ngày có ca phải nằm từ hôm nay đến tối đa{" "}
                  {SHIFT_MAX_DAYS_AHEAD} ngày tới.
                </p>
              ) : null}
              {targetWeekStart === sourceWeekStart ? (
                <p role="alert" className="mt-1 text-destructive">
                  Tuần đích phải khác tuần nguồn.
                </p>
              ) : null}
              <p className="mt-1 text-muted-foreground">
                Nếu xung đột phát sinh trước khi lưu, toàn bộ thao tác sẽ được
                hủy.
              </p>
            </div>
          ) : null}
          <div className="flex justify-end gap-2 border-t pt-4">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => onOpenChange(false)}
            >
              Hủy
            </Button>
            <Button
              type="submit"
              disabled={
                saving ||
                loading ||
                Boolean(loadError) ||
                proposals.length === 0 ||
                !mondayTarget ||
                !targetDateValid ||
                targetWeekStart === sourceWeekStart ||
                preview.conflictCount > 0 ||
                inactiveTemplateShifts.length > 0 ||
                invalidCustomShifts.length > 0 ||
                unsupportedOvernightShifts.length > 0
              }
            >
              {saving ? "Đang sao chép…" : "Sao chép tuần"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
