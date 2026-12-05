"use client";

import { useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { normalizeText } from "../schema/receptionRules";
import { useReception } from "./ReceptionProvider";
import {
  DataTable,
  PatientName,
  SelectField,
  Status,
  TextField,
  timeText,
  SEARCH_MAX_LENGTH,
} from "./ReceptionUi";

export { VisitDetail, VisitScreen } from "./LiveVisitScreens";
import { VisitDetail } from "./LiveVisitScreens";
export function OrderScreen() {
  const { data: s } = useReception();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [visitId, setVisitId] = useState("");
  const list = s!.orders.filter((o) => {
    const v = s!.visits.find((v) => v.id === o.visitId)!,
      p = s!.patients.find((p) => p.id === v.patientId)!;
    return (
      (!status || o.status === status) &&
      (!category ||
        s!.services.find((v) => v.id === o.serviceId)!.category === category) &&
      normalizeText(`${p.name} ${p.id} ${o.id} ${v.id}`).includes(
        normalizeText(search),
      )
    );
  });
  return (
    <>
      <PageHeader
        title="Trạng thái chỉ định"
        description="Xem tiến độ hình ảnh và xét nghiệm để hướng dẫn bệnh nhân đến đúng phòng."
      />
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <TextField
          label="Bệnh nhân / mã chỉ định / lượt khám"
          value={search}
          maxLength={SEARCH_MAX_LENGTH}
          onChange={setSearch}
        />
        <SelectField
          label="Nhóm dịch vụ"
          value={category}
          onChange={setCategory}
          options={[
            { value: "", label: "Tất cả" },
            { value: "imaging", label: "Chẩn đoán hình ảnh" },
            { value: "lab", label: "Xét nghiệm" },
          ]}
        />
        <SelectField
          label="Trạng thái"
          value={status}
          onChange={setStatus}
          options={[
            { value: "", label: "Tất cả" },
            { value: "pending", label: "Chờ thanh toán" },
            { value: "paid", label: "Đã thanh toán" },
            { value: "results", label: "Đã có kết quả" },
            { value: "cancelled", label: "Đã hủy" },
          ]}
        />
      </div>
      <DataTable
        key={`${search}-${status}-${category}`}
        label="Chỉ định cận lâm sàng"
        headers={[
          "Chỉ định",
          "Bệnh nhân",
          "Dịch vụ",
          "Phòng",
          "Trạng thái",
          "Thao tác",
        ]}
        rows={list.map((o) => {
          const v = s!.visits.find((v) => v.id === o.visitId)!,
            p = s!.patients.find((p) => p.id === v.patientId)!;
          return {
            id: o.id,
            cells: [
              <div key="id">
                {o.id}
                <p className="text-xs text-muted-foreground">
                  {o.visitId} · đợt {o.round}
                </p>
              </div>,
              <PatientName key="patient" name={p.name} code={p.id} />,
              s!.services.find((v) => v.id === o.serviceId)!.name,
              s!.rooms.find((r) => r.id === o.roomId)!.name,
              <div key="status">
                <Status value={o.status} />
                {o.cancellationReason && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {o.cancellationReason}
                  </p>
                )}
              </div>,
              <Button
                key="view"
                variant="outline"
                onClick={() => setVisitId(o.visitId)}
              >
                Xem tiến trình
              </Button>,
            ],
          };
        })}
      />
      {visitId && (
        <VisitDetail visitId={visitId} onClose={() => setVisitId("")} />
      )}
    </>
  );
}
