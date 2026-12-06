"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Clock3, LoaderCircle, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import {
  listShiftTemplates,
  updateShiftTemplate,
  type ShiftTemplate,
} from "../api/shiftTemplateApi";

function sameTemplate(left: ShiftTemplate, right: ShiftTemplate) {
  return (
    left.displayName === right.displayName &&
    formatTime(left.startsAtLocal) === formatTime(right.startsAtLocal) &&
    formatTime(left.endsAtLocal) === formatTime(right.endsAtLocal) &&
    left.endDayOffset === right.endDayOffset &&
    left.slotDurationMinutes === right.slotDurationMinutes &&
    left.endBufferMinutes === right.endBufferMinutes &&
    left.active === right.active
  );
}

function formatTime(value: string) {
  return value.slice(0, 5);
}

function bookingCutoff(item: ShiftTemplate): string | null {
  if (
    !/^\d{2}:\d{2}/.test(item.endsAtLocal) ||
    !Number.isInteger(item.endBufferMinutes) ||
    item.endBufferMinutes < 0
  )
    return null;
  const [hours, minutes] = item.endsAtLocal.split(":").map(Number);
  const total =
    hours * 60 + minutes + item.endDayOffset * 1440 - item.endBufferMinutes;
  if (total < 0 || total >= 2880) return null;
  const time = `${String(Math.floor((total % 1440) / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
  return total >= 1440 ? `${time} ngày hôm sau` : time;
}

function templateError(item: ShiftTemplate): string | null {
  if (!item.displayName.trim()) return "Vui lòng nhập tên ca.";
  const timeMinutes = (value: string) => {
    if (!/^\d{2}:\d{2}(?::\d{2})?$/.test(value)) return NaN;
    const [hours, minutes] = value.split(":").map(Number);
    return hours < 24 && minutes < 60 ? hours * 60 + minutes : NaN;
  };
  const start = timeMinutes(item.startsAtLocal);
  const end = timeMinutes(item.endsAtLocal);
  if (!Number.isFinite(start) || !Number.isFinite(end))
    return "Vui lòng nhập giờ bắt đầu và kết thúc hợp lệ.";
  const duration = end - start + item.endDayOffset * 1440;
  if (duration <= 0 || duration > 1440)
    return "Giờ kết thúc phải sau giờ bắt đầu và ca không quá 24 giờ.";
  if (
    !Number.isInteger(item.slotDurationMinutes) ||
    item.slotDurationMinutes <= 0 ||
    !Number.isInteger(item.endBufferMinutes) ||
    item.endBufferMinutes < 0
  )
    return "Thời lượng slot phải lớn hơn 0 và dự phòng không được âm.";
  if (duration < item.slotDurationMinutes + item.endBufferMinutes)
    return "Thời lượng ca phải đủ cho một slot và khoảng dự phòng.";
  return null;
}

export function ShiftTemplateDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [items, setItems] = useState<ShiftTemplate[]>([]);
  const [savedItems, setSavedItems] = useState<ShiftTemplate[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState("");
  const [messageIsError, setMessageIsError] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setLoaded(false);
    setMessage("");
    setMessageIsError(false);
    try {
      const result = await listShiftTemplates(signal);
      setItems(result.items);
      setSavedItems(result.items);
      setSelectedId(result.items[0]?.id ?? null);
      setLoaded(true);
    } catch {
      if (!signal?.aborted) {
        setMessage("Không tải được cấu hình ca. Vui lòng thử tải lại.");
        setMessageIsError(true);
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    void listShiftTemplates(controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setItems(result.items);
        setSavedItems(result.items);
        setSelectedId(result.items[0]?.id ?? null);
        setLoaded(true);
        setMessage("");
        setMessageIsError(false);
        setLoading(false);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setMessage("Không tải được cấu hình ca. Vui lòng thử tải lại.");
        setMessageIsError(true);
        setLoading(false);
      });
    return () => {
      controller.abort();
    };
  }, [load, open]);

  const savedById = useMemo(
    () => new Map(savedItems.map((item) => [item.id, item])),
    [savedItems],
  );
  const changedItems = items.filter((item) => {
    const saved = savedById.get(item.id);
    return saved ? !sameTemplate(item, saved) : false;
  });
  const activeCount = items.filter((item) => item.active).length;
  const selectedItem = items.find((item) => item.id === selectedId) ?? null;

  const change = (id: string, patch: Partial<ShiftTemplate>) => {
    setMessage("");
    setItems((current) =>
      current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  };

  async function saveChanges() {
    if (saving || changedItems.length === 0) return;
    const invalid = changedItems
      .map((item) => ({ item, error: templateError(item) }))
      .find((entry) => entry.error);
    if (invalid) {
      setSelectedId(invalid.item.id);
      setMessageIsError(true);
      setMessage(
        `${invalid.item.displayName || invalid.item.code}: ${invalid.error}`,
      );
      return;
    }
    setSaving(true);
    setMessage("");
    setMessageIsError(false);

    const results = await Promise.allSettled(
      changedItems.map((item) => updateShiftTemplate(item)),
    );
    const successful = results.flatMap((result) =>
      result.status === "fulfilled" ? [result.value] : [],
    );

    if (successful.length > 0) {
      setItems((current) =>
        current.map(
          (item) => successful.find((saved) => saved.id === item.id) ?? item,
        ),
      );
      setSavedItems((current) => {
        const byId = new Map(current.map((item) => [item.id, item]));
        successful.forEach((item) => byId.set(item.id, item));
        return [...byId.values()];
      });
    }

    const failedCount = results.length - successful.length;
    setMessageIsError(failedCount > 0);
    setMessage(
      failedCount === 0
        ? `Đã lưu ${successful.length} cấu hình ca.`
        : successful.length > 0
          ? `Đã lưu ${successful.length}/${results.length} cấu hình. Các ca còn lại vẫn được giữ để bạn thử lại.`
          : "Không lưu được cấu hình. Dữ liệu vẫn được giữ; hãy thử lại.",
    );
    setSaving(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={
        saving
          ? undefined
          : (nextOpen) => {
              if (
                !nextOpen &&
                changedItems.length > 0 &&
                !window.confirm("Bạn có thay đổi chưa lưu. Đóng mà không lưu?")
              )
                return;
              onOpenChange(nextOpen);
            }
      }
    >
      <DialogContent className="flex max-h-[min(90dvh,900px)] flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl">
        <DialogHeader className="shrink-0 border-b px-5 py-4 pr-12 sm:px-6 sm:py-5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <DialogTitle className="text-lg">Cấu hình ca làm việc</DialogTitle>
            {loaded ? (
              <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
                {activeCount} ca đang sử dụng
              </span>
            ) : null}
          </div>
          <DialogDescription className="max-w-3xl leading-relaxed">
            Chọn mẫu ca để chỉnh giờ và cách nhận lịch. Thay đổi áp dụng cho ca
            được xếp sau khi lưu; ca đã xếp giữ cấu hình hiện tại.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {loading || (!loaded && !message) ? (
            <div
              className="flex min-h-40 items-center justify-center gap-2 text-sm text-muted-foreground"
              role="status"
            >
              <LoaderCircle
                className="size-4 animate-spin"
                aria-hidden="true"
              />
              Đang tải cấu hình ca…
            </div>
          ) : null}

          {!loading && !loaded ? (
            <div className="flex min-h-40 flex-col items-center justify-center gap-3 text-center">
              <p className="text-sm text-destructive" role="alert">
                {message}
              </p>
              <Button
                type="button"
                variant="outline"
                onClick={() => void load()}
              >
                Tải lại
              </Button>
            </div>
          ) : null}

          {loaded && items.length === 0 ? (
            <p className="m-5 rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              Chưa có mẫu ca làm việc.
            </p>
          ) : null}

          {loaded && items.length > 0 ? (
            <div className="grid md:grid-cols-[15rem_minmax(0,1fr)]">
              <aside className="border-b p-4 md:sticky md:top-0 md:self-start md:border-r md:border-b-0 md:p-5">
                <p className="mb-3 text-sm font-semibold">Mẫu ca</p>
                <label
                  htmlFor="shift-template-picker"
                  className="mb-2 block text-xs font-medium text-muted-foreground md:sr-only"
                >
                  Chọn mẫu cần chỉnh
                </label>
                <NativeSelect
                  id="shift-template-picker"
                  className="w-full md:hidden"
                  value={selectedItem?.id ?? ""}
                  disabled={saving}
                  onChange={(event) => setSelectedId(event.target.value)}
                >
                  {items.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.displayName || "Ca chưa đặt tên"} ·{" "}
                      {formatTime(item.startsAtLocal)}–
                      {formatTime(item.endsAtLocal)}
                    </option>
                  ))}
                </NativeSelect>
                <nav
                  aria-label="Chọn mẫu ca để chỉnh"
                  className="hidden gap-1 md:grid"
                >
                  {items.map((item) => {
                    const selected = selectedItem?.id === item.id;
                    const changed = changedItems.some(
                      (changedItem) => changedItem.id === item.id,
                    );
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setSelectedId(item.id)}
                        disabled={saving}
                        className={`flex min-h-16 w-full flex-col justify-center gap-1 rounded-lg border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-wait ${selected ? "border-primary/40 bg-secondary/70" : "border-transparent hover:border-border hover:bg-muted/40"}`}
                      >
                        <span className="flex w-full items-center gap-2">
                          <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                            {item.displayName || "Ca chưa đặt tên"}
                          </span>
                          {changed ? (
                            <span className="shrink-0 text-xs font-medium text-warning">
                              Chưa lưu
                            </span>
                          ) : null}
                        </span>
                        <span className="text-sm text-muted-foreground tabular-nums">
                          {formatTime(item.startsAtLocal)}–
                          {formatTime(item.endsAtLocal)}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {item.active ? "Đang sử dụng" : "Đã ngừng"}
                        </span>
                      </button>
                    );
                  })}
                </nav>
              </aside>

              <section aria-label="Chỉnh mẫu ca" className="min-w-0 p-4 sm:p-6">
                {selectedItem ? (
                  <div className="mx-auto grid max-w-3xl gap-5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h2 className="text-base font-semibold">
                          {selectedItem.displayName || "Ca chưa đặt tên"}
                        </h2>
                        <p className="mt-1 text-sm text-muted-foreground">
                          Chỉnh thời gian và quy tắc nhận lịch cho mẫu ca này.
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${selectedItem.active ? "bg-secondary text-secondary-foreground" : "bg-muted text-muted-foreground"}`}
                      >
                        {selectedItem.active ? "Đang sử dụng" : "Đã ngừng"}
                      </span>
                    </div>

                    <section
                      aria-label="Tóm tắt giờ nhận lịch"
                      className="flex items-start gap-3 rounded-lg bg-secondary/60 px-4 py-3.5"
                    >
                      <Clock3
                        className="mt-0.5 size-5 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-muted-foreground">
                          Khung giờ nhận lịch
                        </p>
                        <p className="mt-0.5 text-base font-semibold tabular-nums">
                          {formatTime(selectedItem.startsAtLocal)}–
                          {formatTime(selectedItem.endsAtLocal)}
                          {selectedItem.endDayOffset ? " ngày hôm sau" : ""}
                        </p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          Mỗi lượt cách nhau {selectedItem.slotDurationMinutes}{" "}
                          phút
                          {bookingCutoff(selectedItem)
                            ? ` · Nhận lịch đến ${bookingCutoff(selectedItem)}`
                            : ""}
                        </p>
                      </div>
                    </section>

                    <section
                      aria-labelledby="shift-info-heading"
                      className="grid gap-4"
                    >
                      <h3
                        id="shift-info-heading"
                        className="text-sm font-semibold"
                      >
                        Thông tin ca
                      </h3>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
                          Tên ca
                          <Input
                            required
                            maxLength={80}
                            className="h-11"
                            value={selectedItem.displayName}
                            onChange={(event) =>
                              change(selectedItem.id, {
                                displayName: event.target.value,
                              })
                            }
                            disabled={saving}
                          />
                        </label>
                        <label className="grid gap-1.5 text-sm font-medium">
                          Bắt đầu
                          <Input
                            required
                            type="time"
                            className="h-11 tabular-nums"
                            value={formatTime(selectedItem.startsAtLocal)}
                            onChange={(event) =>
                              change(selectedItem.id, {
                                startsAtLocal: event.target.value,
                              })
                            }
                            disabled={saving}
                          />
                        </label>
                        <label className="grid gap-1.5 text-sm font-medium">
                          Kết thúc
                          <Input
                            required
                            type="time"
                            className="h-11 tabular-nums"
                            value={formatTime(selectedItem.endsAtLocal)}
                            onChange={(event) =>
                              change(selectedItem.id, {
                                endsAtLocal: event.target.value,
                              })
                            }
                            disabled={saving}
                          />
                        </label>
                        {selectedItem.endDayOffset === 1 ? (
                          <p className="text-sm text-muted-foreground sm:col-span-2">
                            Mẫu ca cũ kết thúc vào ngày hôm sau; thông tin này
                            được giữ nguyên khi lưu.
                          </p>
                        ) : null}
                      </div>
                    </section>

                    <section
                      aria-labelledby="booking-rules-heading"
                      className="grid gap-4 border-t pt-4"
                    >
                      <div>
                        <h3
                          id="booking-rules-heading"
                          className="text-sm font-semibold"
                        >
                          Giờ nhận lịch khám
                        </h3>
                        <p className="mt-1 text-sm text-muted-foreground">
                          Áp dụng khi xếp ca cho bác sĩ.
                        </p>
                      </div>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <label className="grid content-start gap-1.5 text-sm font-medium">
                          Khoảng cách giữa các giờ hẹn (phút)
                          <Input
                            required
                            type="number"
                            min={1}
                            className="h-11"
                            value={selectedItem.slotDurationMinutes}
                            onChange={(event) =>
                              change(selectedItem.id, {
                                slotDurationMinutes: Number(event.target.value),
                              })
                            }
                            disabled={saving}
                          />
                          <span className="text-xs font-normal text-muted-foreground">
                            Ví dụ 30 phút: 08:00, 08:30, 09:00.
                          </span>
                        </label>
                        <label className="grid content-start gap-1.5 text-sm font-medium">
                          Thời gian dự phòng cuối ca (phút)
                          <Input
                            required
                            type="number"
                            min={0}
                            className="h-11"
                            value={selectedItem.endBufferMinutes}
                            onChange={(event) =>
                              change(selectedItem.id, {
                                endBufferMinutes: Number(event.target.value),
                              })
                            }
                            disabled={saving}
                          />
                          <span className="text-xs font-normal text-muted-foreground">
                            Giữ khoảng này ở cuối ca, không nhận lịch mới.
                          </span>
                        </label>
                      </div>
                    </section>

                    <label className="flex min-h-12 cursor-pointer items-center gap-3 border-t pt-3 text-sm font-medium">
                      <input
                        type="checkbox"
                        className="size-4 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        checked={selectedItem.active}
                        onChange={(event) =>
                          change(selectedItem.id, {
                            active: event.target.checked,
                          })
                        }
                        disabled={saving}
                      />
                      <span>
                        Cho phép dùng mẫu ca này
                        <span className="mt-1 block text-xs font-normal text-muted-foreground">
                          Khi tắt, mẫu không xuất hiện khi xếp ca mới.
                        </span>
                      </span>
                    </label>
                  </div>
                ) : null}
              </section>
            </div>
          ) : null}
        </div>

        {loaded && items.length > 0 ? (
          <DialogFooter className="mx-0 mb-0 shrink-0 items-center rounded-none border-t bg-background px-5 py-3 sm:px-6">
            <p
              className="min-h-5 flex-1 text-sm"
              role={message ? (messageIsError ? "alert" : "status") : undefined}
            >
              {message ||
                (changedItems.length > 0
                  ? `${changedItems.length} ca có thay đổi chưa lưu.`
                  : "Chưa có thay đổi cần lưu.")}
            </p>
            <Button
              type="button"
              onClick={() => void saveChanges()}
              disabled={saving || changedItems.length === 0}
            >
              {saving ? (
                <LoaderCircle
                  className="animate-spin"
                  data-icon="inline-start"
                  aria-hidden="true"
                />
              ) : changedItems.length === 0 && message ? (
                <Check data-icon="inline-start" aria-hidden="true" />
              ) : (
                <Save data-icon="inline-start" aria-hidden="true" />
              )}
              {saving
                ? "Đang lưu…"
                : changedItems.length > 0
                  ? `Lưu ${changedItems.length} thay đổi`
                  : "Đã lưu"}
            </Button>
          </DialogFooter>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
