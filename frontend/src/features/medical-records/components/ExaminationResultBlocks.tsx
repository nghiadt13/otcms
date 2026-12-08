import {
  ClipboardList,
  FileText,
  FlaskConical,
  IdCard,
  Image as ImageIcon,
  Pill,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import type {
  ExaminationResult,
  ResultBlock,
} from "../types/examinationResult";
import { AdministrativeBlock } from "./AdministrativeBlock";
import { ExaminationBlock } from "./ExaminationBlock";
import { ImagingBlock } from "./ImagingBlock";
import { LaboratoryBlock } from "./LaboratoryBlock";
import { PrescriptionsBlock } from "./PrescriptionsBlock";
import { ResultSection } from "./ResultSection";
import { ResultSheetBlock } from "./ResultSheetBlock";

export interface ResultSectionView {
  id: string;
  title: string;
  /** Nhãn ngắn cho mục lục. */
  shortTitle: string;
  icon: LucideIcon;
  body: ReactNode;
}

/**
 * Các khối hiển thị của một lượt, theo thứ tự cố định. Một khối chỉ vào danh sách khi
 * BE liệt kê nó trong `visibleBlocks` VÀ có dữ liệu; thiếu một trong hai thì không có
 * cả tiêu đề lẫn nội dung.
 */
export function buildResultSections(
  result: ExaminationResult,
): ResultSectionView[] {
  const visible = new Set<ResultBlock>(result.visibleBlocks);
  const candidates: {
    block: ResultBlock;
    view: Omit<ResultSectionView, "body">;
    body: ReactNode;
  }[] = [
    {
      block: "ADMINISTRATIVE",
      view: {
        id: "hanh-chinh",
        title: "Thông tin hành chính",
        shortTitle: "Hành chính",
        icon: IdCard,
      },
      body: result.administrative && (
        <AdministrativeBlock info={result.administrative} />
      ),
    },
    {
      block: "EXAMINATION",
      view: {
        id: "kham",
        title: "Kết quả khám",
        shortTitle: "Khám",
        icon: ClipboardList,
      },
      body: result.examination && (
        <ExaminationBlock examination={result.examination} />
      ),
    },
    {
      block: "IMAGING",
      view: {
        id: "hinh-anh",
        title: "Hình ảnh",
        shortTitle: "Hình ảnh",
        icon: ImageIcon,
      },
      body: result.imaging && (
        <ImagingBlock items={result.imaging} profileId={result.patient.id} />
      ),
    },
    {
      block: "LABORATORY",
      view: {
        id: "xet-nghiem",
        title: "Xét nghiệm",
        shortTitle: "Xét nghiệm",
        icon: FlaskConical,
      },
      body: result.laboratory && <LaboratoryBlock groups={result.laboratory} />,
    },
    {
      block: "PRESCRIPTIONS",
      view: {
        id: "don-thuoc",
        title: "Đơn thuốc",
        shortTitle: "Đơn thuốc",
        icon: Pill,
      },
      body: result.prescriptions && (
        <PrescriptionsBlock items={result.prescriptions} />
      ),
    },
    {
      block: "RESULT_SHEET",
      view: {
        id: "phieu-ket-qua",
        title: "Phiếu kết quả",
        shortTitle: "Phiếu kết quả",
        icon: FileText,
      },
      body: result.resultSheets && (
        <ResultSheetBlock sheets={result.resultSheets} />
      ),
    },
  ];
  return candidates
    .filter(({ block, body }) => visible.has(block) && Boolean(body))
    .map(({ view, body }) => ({ ...view, body }));
}

/** Các khối của lượt khám dạng accordion, mỗi khối một mục h2 có id neo cho mục lục. */
export function ExaminationResultBlocks({
  sections,
  openIds,
  onToggle,
}: {
  sections: ResultSectionView[];
  openIds: ReadonlySet<string>;
  onToggle: (id: string) => void;
}) {
  return (
    <div className="space-y-3">
      {sections.map((section) => (
        <ResultSection
          key={section.id}
          id={section.id}
          title={section.title}
          icon={section.icon}
          open={openIds.has(section.id)}
          onToggle={() => onToggle(section.id)}
        >
          {section.body}
        </ResultSection>
      ))}
    </div>
  );
}
