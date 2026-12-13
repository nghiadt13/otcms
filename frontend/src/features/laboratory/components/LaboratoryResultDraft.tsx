"use client";

import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/api/client";
import { notifyError, notifySuccess } from "@/lib/messages/notify";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { toast } from "sonner";

type Value = {
  indicator: string;
  value: string;
  unit: string;
  referenceRange: string;
  comment: string;
  abnormal: boolean | null;
};

function isValidResult(value: string) {
  return /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(value.trim());
}

function normalizeValues(raw: Value[]) {
  return raw.map((v) => ({
    indicator: v.indicator ?? "",
    value: v.value ?? "",
    unit: v.unit ?? "",
    referenceRange: v.referenceRange ?? "",
    comment: v.comment ?? "",
    abnormal: v.abnormal ?? null,
  }));
}

export function LaboratoryResultDraft({
  orderId,
  approved = false,
  onIssued,
}: {
  orderId: string;
  approved?: boolean;
  onIssued?: () => void;
}) {
  const [values, setValues] = useState<Value[]>([]);
  const [touchedResults, setTouchedResults] = useState<Record<number, boolean>>(
    {},
  );
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [reload, setReload] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [checked, setChecked] = useState(false);
  const [critical, setCritical] = useState("");
  const [issuedOverride, setIssuedOverride] = useState(false);
  const issued = approved || issuedOverride;
  const [correcting, setCorrecting] = useState(false);
  const [reason, setReason] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    apiRequest<{ values: Value[] }>(
      `/api/v1/laboratory/orders/${encodeURIComponent(orderId)}/${approved ? "result" : "result-draft"}`,
      { signal: controller.signal },
    )
      .then((result) => {
        if (!controller.signal.aborted) {
          setValues(normalizeValues(result.values));
          setLoadError(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [orderId, approved, reload]);
  async function save() {
    setPending(true);
    try {
      await apiRequest(
        `/api/v1/laboratory/orders/${encodeURIComponent(orderId)}/result-draft`,
        { method: "PUT", body: JSON.stringify({ values }) },
      );
      setDirty(false);
      setChecked(false);
      toast.success("Đã lưu bản nháp. Kết quả chưa gửi cho bác sĩ.");
    } catch {
      toast.error("Không thể lưu bản nháp. Vui lòng kiểm tra và thử lại.");
    } finally {
      setPending(false);
    }
  }
  async function approve() {
    setPending(true);
    try {
      await apiRequest(
        `/api/v1/laboratory/orders/${encodeURIComponent(orderId)}/result-approval`,
        {
          method: "POST",
          body: JSON.stringify({
            checked,
            critical: critical === "yes",
          }),
        },
      );
      setIssuedOverride(true);
      onIssued?.();
      toast.success("Đã gửi kết quả cho bác sĩ.");
    } catch {
      toast.error(
        "Không thể duyệt kết quả. Kiểm tra chỉ số và trạng thái chỉ định.",
      );
    } finally {
      setPending(false);
    }
  }
  async function correct() {
    setPending(true);
    try {
      const result = await apiRequest<{ values: Value[] }>(
        `/api/v1/laboratory/orders/${encodeURIComponent(orderId)}/result-corrections`,
        {
          method: "POST",
          body: JSON.stringify({
            reason: reason.trim(),
            values,
          }),
        },
      );
      setValues(normalizeValues(result.values));
      setCorrecting(false);
      setReason("");
      setTouchedResults({});
      notifySuccess("MSG-45");
    } catch (error) {
      notifyError(error);
    } finally {
      setPending(false);
    }
  }
  if (loading)
    return (
      <p role="status">
        {approved ? "Đang tải kết quả xét nghiệm..." : "Đang tải bản nháp..."}
      </p>
    );
  if (loadError)
    return (
      <div role="alert">
        {approved
          ? "Không thể tải kết quả xét nghiệm."
          : "Không thể tải bản nháp."}{" "}
        <Button
          variant="outline"
          onClick={() => {
            setLoading(true);
            setReload((n) => n + 1);
          }}
        >
          Thử lại
        </Button>
      </div>
    );
  if (values.length === 0)
    return (
      <p role="alert" className="text-sm text-destructive">
        Dịch vụ xét nghiệm chưa có thông số được cấu hình. Vui lòng báo quản trị
        viên kiểm tra danh mục dịch vụ.
      </p>
    );
  const correctionInvalid =
    !reason.trim() ||
    values.some(
      (v) =>
        !isValidResult(v.value) ||
        !v.unit.trim() ||
        !v.referenceRange.trim() ||
        v.abnormal === null,
    );
  return (
    <section className="space-y-4 border-t pt-4">
      <h3 className="font-semibold">
        {issued
          ? "Kết quả xét nghiệm đã gửi bác sĩ"
          : "Nhập kết quả xét nghiệm"}
      </h3>
      <p className="text-sm text-muted-foreground">
        Nhập kết quả dạng số không âm cho từng chỉ số. Tên chỉ số, đơn vị và
        khoảng tham chiếu được cấu hình sẵn.
      </p>
      {values.map((item, index) => (
        <fieldset
          key={index}
          disabled={issued && !correcting}
          className="grid gap-3 rounded-md border p-4 sm:grid-cols-2"
        >
          <legend>Chỉ số {index + 1}</legend>
          {(
            [
              ["indicator", "Tên chỉ số"],
              ["value", "Kết quả"],
              ["unit", "Đơn vị"],
              ["referenceRange", "Khoảng tham chiếu"],
              ["comment", "Ghi chú"],
            ] as const
          ).map(([field, label]) => (
            <label key={field} className="space-y-1 text-sm">
              <span>{label}</span>
              <Input
                value={item[field]}
                type="text"
                inputMode={field === "value" ? "decimal" : undefined}
                onBlur={() => {
                  if (field === "value") {
                    setTouchedResults((current) => ({
                      ...current,
                      [index]: true,
                    }));
                  }
                }}
                aria-invalid={
                  field === "value" &&
                  touchedResults[index] === true &&
                  !isValidResult(item.value)
                }
                readOnly={
                  field === "indicator" ||
                  field === "unit" ||
                  field === "referenceRange"
                }
                className={
                  field === "indicator" ||
                  field === "unit" ||
                  field === "referenceRange"
                    ? "bg-muted"
                    : undefined
                }
                onChange={(event) => {
                  if (
                    field === "indicator" ||
                    field === "unit" ||
                    field === "referenceRange"
                  )
                    return;
                  setDirty(true);
                  setChecked(false);
                  if (field === "value") {
                    setTouchedResults((current) => ({
                      ...current,
                      [index]: true,
                    }));
                  }
                  setValues((current) =>
                    current.map((row, i) =>
                      i === index
                        ? { ...row, [field]: event.target.value }
                        : row,
                    ),
                  );
                }}
              />
              {field === "value" &&
                touchedResults[index] === true &&
                !isValidResult(item.value) && (
                  <span className="text-destructive" role="alert">
                    {item.value.trim() === ""
                      ? "Vui lòng nhập kết quả."
                      : "Kết quả phải là số không âm (ví dụ: 3.5)."}
                  </span>
                )}
            </label>
          ))}
          <label className="space-y-1 text-sm">
            <span>Trạng thái chỉ số</span>
            <NativeSelect
              className="w-full"
              required
              value={
                item.abnormal === null
                  ? ""
                  : item.abnormal
                    ? "abnormal"
                    : "normal"
              }
              onChange={(event) => {
                setDirty(true);
                setChecked(false);
                const abnormal =
                  event.target.value === ""
                    ? null
                    : event.target.value === "abnormal";
                setValues((current) =>
                  current.map((row, i) =>
                    i === index ? { ...row, abnormal } : row,
                  ),
                );
              }}
            >
              <option value="">Chọn trạng thái</option>
              <option value="normal">Bình thường</option>
              <option value="abnormal">Bất thường</option>
            </NativeSelect>
          </label>
        </fieldset>
      ))}
      {!issued && (
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={
              pending ||
              values.some(
                (item) => !item.indicator.trim() || !isValidResult(item.value),
              )
            }
            onClick={() => void save()}
          >
            Lưu bản nháp
          </Button>
        </div>
      )}
      {issued && !correcting && (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setCorrecting(true)}>
            Sửa kết quả
          </Button>
        </div>
      )}
      {issued && correcting && (
        <div className="space-y-3 rounded-md border p-4">
          <label className="block space-y-1 text-sm">
            <span>Lý do sửa</span>
            <Input
              required
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Nhập lý do sửa kết quả"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={pending || correctionInvalid}
              onClick={() => void correct()}
            >
              Lưu sửa kết quả
            </Button>
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => {
                setCorrecting(false);
                setReason("");
                setTouchedResults({});
                setLoading(true);
                setReload((n) => n + 1);
              }}
            >
              Hủy
            </Button>
          </div>
        </div>
      )}
      {!issued && (
        <>
          <div className="space-y-3">
            <div className="flex flex-col items-start gap-2">
              <span id="critical-result-label" className="text-sm font-medium">
                Kết quả có giá trị nguy cấp?
              </span>
              <NativeSelect
                aria-labelledby="critical-result-label"
                className="w-48"
                value={critical}
                onChange={(event) => setCritical(event.target.value)}
              >
                <option value="">Chọn tình trạng</option>
                <option value="no">Không</option>
                <option value="yes">Có</option>
              </NativeSelect>
            </div>
          </div>
          <div className="space-y-3 rounded-md border p-4">
            <h3 className="font-semibold">Đối chiếu và gửi bác sĩ</h3>
            <label className="flex gap-2">
              <input
                type="checkbox"
                checked={checked}
                onChange={(event) => setChecked(event.target.checked)}
              />
              <span>
                Tôi đã đối chiếu bệnh nhân, mã mẫu, xét nghiệm, chỉ số, đơn vị
                và khoảng tham chiếu với kết quả trên máy.
              </span>
            </label>
            <Button
              disabled={
                pending ||
                dirty ||
                !checked ||
                !critical ||
                values.some(
                  (v) =>
                    !v.unit.trim() ||
                    !v.referenceRange.trim() ||
                    v.abnormal === null,
                )
              }
              onClick={() => void approve()}
            >
              Duyệt và gửi bác sĩ
            </Button>
            {dirty && <p className="text-sm">Lưu bản nháp trước khi duyệt.</p>}
          </div>
        </>
      )}
    </section>
  );
}
