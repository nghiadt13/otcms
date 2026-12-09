import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/apiError";
import { TechnicianImagingUploadScreen } from "./TechnicianImagingUploadScreen";

const ingest = vi.hoisted(() => ({
  listAssignedImagingUploadWork: vi.fn(),
  getLatestImagingOperation: vi.fn(),
  uploadImagingStudy: vi.fn(),
}));
vi.mock("../api/imagingIngestApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api/imagingIngestApi")>()),
  ...ingest,
}));

const work = {
  requestId: "req-1",
  attemptId: "att-1",
  visitId: "v1",
  patient: {
    patientProfileId: "p1",
    patientCode: "BN-000001",
    fullName: "Nguyễn Văn A",
    dateOfBirth: null,
    gender: null,
  },
  currentStudyRef: null,
  serviceId: "s1",
  serviceName: "CT ngực",
  imagingType: "CT",
  bodyArea: null,
  clinicalReason: null,
  technicianInstructions: null,
  roomId: "r1",
  status: "PENDING",
  version: 0,
  createdAt: "2026-11-30T01:00:00Z",
  updatedAt: "2026-11-30T01:00:00Z",
};

/** 128 byte preamble + "DICM": đủ để được coi là file DICOM. */
function dicomFile(name: string) {
  const bytes = new Uint8Array(140);
  "DICM".split("").forEach((ch, i) => (bytes[128 + i] = ch.charCodeAt(0)));
  return new File([bytes], name);
}

const UPLOAD_BUTTON = "Tải lên và gửi bác sĩ";

async function renderScreen() {
  render(<TechnicianImagingUploadScreen requestId="req-1" />);
  await screen.findByRole("button", { name: "Chọn file" });
}

it("shows the patient profile code supplied by the backend", async () => {
  await renderScreen();
  expect(screen.getAllByText("BN-000001").length).toBeGreaterThan(0);
});

function selectFiles(files: File[]) {
  fireEvent.change(screen.getByLabelText("Chọn file DICOM hoặc ZIP"), {
    target: { files },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  ingest.listAssignedImagingUploadWork.mockResolvedValue({
    items: [work],
    page: 0,
    size: 100,
    totalElements: 1,
  });
  ingest.getLatestImagingOperation.mockResolvedValue(null);
});

it("bỏ file không phải DICOM và nêu tên file, giữ file DICOM hợp lệ", async () => {
  await renderScreen();
  selectFiles([dicomFile("IM0001"), new File(["x"], "Thumbs.db")]);

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Đã bỏ 1 file không phải DICOM: Thumbs.db",
  );
  expect(screen.getByText("1 file")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: UPLOAD_BUTTON })).toBeEnabled();
});

it("không cho gửi khi trộn ZIP với file DICOM", async () => {
  await renderScreen();
  selectFiles([dicomFile("IM0001"), new File(["zip"], "study.zip")]);

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Không trộn file ZIP với file DICOM",
  );
  expect(screen.getByRole("button", { name: UPLOAD_BUTTON })).toBeDisabled();
});

it("báo đúng nguyên nhân khi BE từ chối vì vượt dung lượng", async () => {
  ingest.uploadImagingStudy.mockRejectedValue(
    new ApiError(422, { errorCode: "IMAGING_UPLOAD_TOO_LARGE" }),
  );
  await renderScreen();
  selectFiles([dicomFile("IM0001")]);
  fireEvent.click(await screen.findByRole("button", { name: UPLOAD_BUTTON }));

  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Study vượt dung lượng tối đa",
    ),
  );
});
