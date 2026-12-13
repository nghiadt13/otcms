import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PatientImagingHistoryScreen } from "./PatientImagingHistoryScreen";

const useLinkedProfiles = vi.hoisted(() => vi.fn());
const historyApi = vi.hoisted(() => ({
  listPatientImagingHistory: vi.fn(),
}));

vi.mock("@/hooks/useLinkedProfiles", () => ({ useLinkedProfiles }));
vi.mock("../api/patientImagingHistoryApi", () => historyApi);

const PROFILES = [
  {
    id: "prof-1",
    fullName: "Nguyễn Văn An",
    relationship: "SELF",
  },
  {
    id: "prof-2",
    fullName: "Nguyễn Thị Lan",
    relationship: "PARENT",
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  useLinkedProfiles.mockReturnValue({
    profiles: PROFILES,
    loading: false,
    error: null,
    reload: vi.fn(),
  });
  historyApi.listPatientImagingHistory.mockImplementation(
    async (patientId: string) => ({
      items:
        patientId === "prof-1"
          ? [
              {
                requestId: "11111111-aaaa-bbbb-cccc-000000000001",
                visitId: "v1",
                imagingType: "X_RAY",
                status: "RESULT_AVAILABLE",
                studyRef: "study-1",
                findingsVersion: 1,
                findingsText: "Bình thường",
                reportId: null,
              },
            ]
          : [
              {
                requestId: "22222222-aaaa-bbbb-cccc-000000000002",
                visitId: "v2",
                imagingType: "ULTRASOUND",
                status: "PENDING",
                studyRef: null,
                findingsVersion: null,
                findingsText: null,
                reportId: null,
              },
            ],
      page: 0,
      size: 100,
      totalElements: 1,
    }),
  );
});
afterEach(cleanup);

it("loads all linked profiles by default with Vietnamese labels and no study/viewer jargon", async () => {
  render(<PatientImagingHistoryScreen />);

  expect(await screen.findByText("X-quang")).toBeInTheDocument();
  expect(screen.getByText("Siêu âm")).toBeInTheDocument();
  expect(screen.getByText("Đã có kết quả")).toBeInTheDocument();
  expect(screen.getByText("Đã chỉ định")).toBeInTheDocument();
  expect(screen.getByText("Xem chi tiết và hình ảnh")).toBeInTheDocument();
  expect(
    screen.getByText("Hình ảnh chưa được phát hành để xem."),
  ).toBeInTheDocument();

  expect(screen.queryByText("X_RAY")).not.toBeInTheDocument();
  expect(screen.queryByText("ULTRASOUND")).not.toBeInTheDocument();
  expect(screen.queryByText("RESULT_AVAILABLE")).not.toBeInTheDocument();
  expect(screen.queryByText(/viewer/i)).not.toBeInTheDocument();
  expect(screen.queryByText(/\bstudy\b/i)).not.toBeInTheDocument();
});
