import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AssignedUploadWorkScreen } from "./AssignedUploadWorkScreen";

const push = vi.hoisted(() => vi.fn());
const ingest = vi.hoisted(() => ({
  listAssignedImagingUploadWork: vi.fn(),
  startImagingAcquisition: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));
vi.mock("../api/imagingIngestApi", () => ingest);

const work = (overrides: Record<string, unknown> = {}) => ({
  requestId: "11111111-aaaa-bbbb-cccc-000000000001",
  attemptId: null,
  visitId: "v1",
  patient: {
    patientProfileId: "p1",
    fullName: "Nguyễn Văn A",
    dateOfBirth: null,
    gender: null,
  },
  currentStudyRef: null,
  serviceId: "s1",
  serviceName: "X-quang ngực",
  imagingType: "XRAY",
  bodyArea: "Ngực",
  clinicalReason: "Ho",
  technicianInstructions: null,
  roomId: "r1",
  status: "PENDING",
  version: 0,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
});
afterEach(cleanup);

it("maps item.status to Vietnamese labels without rendering raw enum keys", async () => {
  ingest.listAssignedImagingUploadWork.mockResolvedValue({
    items: [
      work({ status: "PENDING" }),
      work({
        requestId: "22222222-aaaa-bbbb-cccc-000000000002",
        status: "IN_PROGRESS",
        serviceName: "CT sọ não",
      }),
      work({
        requestId: "33333333-aaaa-bbbb-cccc-000000000003",
        status: "RESULT_AVAILABLE",
        serviceName: "Siêu âm bụng",
      }),
    ],
    page: 0,
    size: 100,
    totalElements: 3,
  });

  render(<AssignedUploadWorkScreen />);
  expect(await screen.findByText("Đã chỉ định")).toBeInTheDocument();
  expect(screen.getByText("Đang thực hiện")).toBeInTheDocument();
  expect(screen.getByText("Đã có kết quả")).toBeInTheDocument();
  expect(screen.queryByText("PENDING")).not.toBeInTheDocument();
  expect(screen.queryByText("IN_PROGRESS")).not.toBeInTheDocument();
  expect(screen.queryByText("RESULT_AVAILABLE")).not.toBeInTheDocument();
});

it("keeps active tab synced with rendered data when only past items exist and allows switching to today", async () => {
  ingest.listAssignedImagingUploadWork.mockResolvedValue({
    items: [
      work({
        createdAt: "2020-01-01T08:00:00Z",
        serviceName: "MRI cột sống",
      }),
    ],
    page: 0,
    size: 100,
    totalElements: 1,
  });

  render(<AssignedUploadWorkScreen />);
  expect(await screen.findByText("MRI cột sống")).toBeInTheDocument();
  expect(screen.getByRole("tab", { name: /Đã qua/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  expect(screen.getByRole("tab", { name: /Hôm nay/ })).toHaveAttribute(
    "aria-selected",
    "false",
  );

  fireEvent.click(screen.getByRole("tab", { name: /Hôm nay/ }));
  expect(screen.getByRole("tab", { name: /Hôm nay/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  expect(screen.getByText("Hôm nay chưa có chỉ định")).toBeInTheDocument();
});
