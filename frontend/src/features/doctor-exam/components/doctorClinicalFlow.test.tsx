import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/apiError";
import { PrescriptionForm } from "./PrescriptionForm";
import { RecordsScreen } from "./RecordsScreen";
import { TreatmentScreen } from "./TreatmentScreen";
import { ClosingScreen } from "./ClosingScreen";
import { DoctorClinicalCockpit } from "./DoctorClinicalCockpit";
import { ExaminationScreen } from "./ExaminationScreen";
import { VisitPatientHeader } from "./VisitPatientHeader";
import { VisitOverview } from "./VisitOverview";
import {
  VisitWorkspaceContent,
  VisitWorkspaceProvider,
} from "./VisitWorkspaceProvider";
import { doctorDemoApi, resetDoctorDemo } from "../api/doctorExamDemoApi";
import type { Prescription } from "../types/doctorExam";
const request = vi.hoisted(() => vi.fn());
// Cổng demo riêng của file: mặc định dùng API thật; chỉ test "ready demo checklist" bật demo.
const apiMode = vi.hoisted(() => ({ demo: false }));
vi.mock("@/lib/api/client", () => ({ apiRequest: request }));
vi.mock("../api/doctorExamApi", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/doctorExamApi")>();
  const { doctorDemoApi } = await import("../api/doctorExamDemoApi");
  return {
    ...actual,
    getDoctorExamApi: () =>
      apiMode.demo ? doctorDemoApi : actual.getDoctorExamApi(),
  };
});
// Nút kết thúc lượt điều hướng về danh sách; test này không chạy trong app router.
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/messages/notify", () => ({
  notifySuccess: vi.fn(),
  notifyError: vi.fn(),
  notifyWarning: vi.fn(),
}));
const line = {
  medicine: "Medicine",
  dose: "1 tablet",
  frequency: "Twice daily",
  usage: "After meals",
};
const rx: Prescription = {
  id: "rx",
  version: 4,
  status: "DRAFT",
  issuedAt: null,
  lines: [line],
};
const dto = {
  id: "rx",
  version: 5,
  status: "DRAFT",
  issuedAt: null,
  items: [{ lineNumber: 1, ...line }],
};
let historyError = false;
let historyItems: unknown[] = [];
let prescription: unknown = null;
beforeEach(() => {
  apiMode.demo = false;
  resetDoctorDemo();
  request.mockReset();
  historyError = false;
  historyItems = [];
  prescription = null;
  request.mockImplementation(async (path: string) => {
    if (path === "/api/v1/doctor/visits/active")
      return {
        items: [
          {
            visitId: "current",
            patientProfileId: "patient",
            patient: { fullName: "Patient", dateOfBirth: null, gender: null },
            visitSource: "WALK_IN",
            linkedAppointmentId: null,
            assignmentId: "a",
            stepCode: "CONSULTATION",
            startedAt: "2026-11-06T00:00:00Z",
            expectedEnd: null,
          },
        ],
      };
    if (path.startsWith("/api/v1/appointments?")) return { items: [] };
    if (path.includes("/medical-history"))
      return {
        conditions: "",
        allergies: "",
        procedures: "",
        injuries: "",
        orthopedicHistory: "",
        version: 1,
      };
    // Live gửi kèm query page/size (và date nếu lọc), nên không so khớp đuôi đường dẫn.
    if (path.includes("/past-medical-records")) {
      if (historyError) throw new ApiError(503);
      return {
        currentVisitId: "current",
        patientProfileId: "patient",
        items: historyItems,
        page: 0,
        size: 20,
        total: historyItems.length,
      };
    }
    if (path.endsWith("/examination"))
      return {
        reasonForVisit: "Pain",
        symptoms: "Pain",
        examinationFindings: "Finding",
        diagnoses: [{ code: "M54.5", type: "PRIMARY" }],
        status: "COMPLETED",
        version: 1,
      };
    if (path.endsWith("/after-visit-advice"))
      throw new ApiError(404, { code: "MSG-41" });
    if (path.endsWith("/prescription")) {
      if (prescription) return prescription;
      throw new ApiError(404, { code: "MSG-41" });
    }
    if (path === "/api/v1/visits/current/exam-queue-entry")
      return {
        visitId: "current",
        queueNumber: 1,
        examStatus: "IN_EXAMINATION",
        source: "WALK_IN",
        appointmentId: null,
        patientProfileId: "patient",
        patientName: "Patient",
        doctorProfileId: "doctor",
        doctorName: "BS. Test",
        roomId: null,
        roomLabel: null,
        serviceId: null,
        queuedAt: null,
        startedAt: null,
        finishedAt: null,
      };
    if (path.includes("imaging-requests")) return { items: [] };
    throw new Error(`Unexpected request: ${path}`);
  });
});
function workspace(child: React.ReactNode) {
  return render(child, {
    wrapper: ({ children }) => (
      <VisitWorkspaceProvider visitId="current">
        {children}
      </VisitWorkspaceProvider>
    ),
  });
}

const activeVisitApi =
  /\/(?:examination|after-visit-advice|prescription|imaging-orders|laboratory-orders|laboratory-results|clinic-services|icd10-codes)(?:\?|$)/;

it("lượt đã hoàn tất giữ nội dung riêng cho Tổng quan, Hồ sơ bệnh nhân và Khám bệnh", async () => {
  const base = request.getMockImplementation()!;
  request.mockImplementation(async (path: string, init?: RequestInit) => {
    if (path === "/api/v1/visits/current/exam-queue-entry")
      return {
        ...(await base(path, init)),
        examStatus: "COMPLETED",
        queuedAt: "2026-11-06T01:15:00Z",
      };
    if (path === "/api/v1/visits/current/result-sheets")
      return {
        items: [
          {
            documentId: "pdf-current",
            status: "ACTIVE",
            version: 2,
            releasedAt: "2026-11-06T02:15:00Z",
          },
        ],
      };
    return base(path, init);
  });
  const { rerender } = workspace(
    <VisitWorkspaceContent>
      <VisitOverview />
    </VisitWorkspaceContent>,
  );
  const summary = within(
    await screen.findByRole("region", { name: "Tóm tắt lượt khám" }),
  );
  expect(summary.getByText("Patient")).toBeVisible();
  expect(summary.getByText("Đã hoàn tất")).toBeVisible();
  expect(summary.getByText("06/11/2026 08:15")).toBeVisible();
  expect(
    summary.getByRole("link", { name: "Xem phiếu kết quả" }),
  ).toHaveAttribute("href", "/doctor/visits/current/examination");
  expect(screen.queryByText("Phiếu kết quả khám")).not.toBeInTheDocument();
  expect(screen.queryByText("Trạng thái chỉ định")).not.toBeInTheDocument();
  expect(request.mock.calls.map(([path]) => path)).toEqual([
    "/api/v1/visits/current/exam-queue-entry",
  ]);

  rerender(
    <VisitWorkspaceContent>
      <RecordsScreen />
    </VisitWorkspaceContent>,
  );
  expect(
    await screen.findByRole("heading", { name: "Hồ sơ bệnh nhân" }),
  ).toBeVisible();
  expect(
    await screen.findByText("Bệnh nhân chưa có lượt khám nào trước đây."),
  ).toBeVisible();
  expect(request).toHaveBeenCalledWith(
    "/api/v1/patient-profiles/patient/medical-history",
    expect.anything(),
  );
  expect(request).toHaveBeenCalledWith(
    "/api/v1/visits/current/past-medical-records?page=0&size=5",
    expect.anything(),
  );
  expect(screen.queryByText("Phiếu kết quả khám")).not.toBeInTheDocument();
  expect(request.mock.calls.map(([path]) => path)).not.toContain(
    "/api/v1/visits/current/result-sheets",
  );

  rerender(
    <VisitWorkspaceContent>
      <DoctorClinicalCockpit />
    </VisitWorkspaceContent>,
  );
  expect(
    await screen.findByRole("heading", { name: "Phiếu kết quả khám" }),
  ).toBeVisible();
  expect(
    await screen.findByRole("button", { name: "Xem phiếu kết quả" }),
  ).toBeVisible();
  expect(screen.getByRole("button", { name: "Sửa kết quả" })).toBeVisible();
  expect(screen.queryByText("Điều kiện hoàn tất")).not.toBeInTheDocument();
  const paths = request.mock.calls.map(([path]) => path);
  expect(paths).toContain("/api/v1/visits/current/result-sheets");
  expect(
    paths.filter((path) => path.endsWith("/exam-queue-entry")),
  ).toHaveLength(1);
  expect(paths.filter((path) => activeVisitApi.test(path))).toEqual([]);
});
it("hồ sơ của lượt hoàn tất hiện lỗi quyền từ backend", async () => {
  const base = request.getMockImplementation()!;
  request.mockImplementation(async (path: string, init?: RequestInit) => {
    if (path === "/api/v1/visits/current/exam-queue-entry")
      return { ...(await base(path, init)), examStatus: "COMPLETED" };
    if (path.includes("/past-medical-records"))
      throw new ApiError(403, { code: "MSG-40" });
    return base(path, init);
  });
  workspace(
    <VisitWorkspaceContent>
      <RecordsScreen />
    </VisitWorkspaceContent>,
  );
  const records = within(
    await screen.findByRole("region", { name: "Hồ sơ bệnh án cũ" }),
  );
  expect(await records.findByRole("alert")).toHaveTextContent(
    "Bạn không có quyền truy cập hoặc thực hiện thao tác này.",
  );
  expect(records.queryByText(/chưa có lượt khám nào/)).not.toBeInTheDocument();
  expect(screen.queryByText("Phiếu kết quả khám")).not.toBeInTheDocument();
});
it("sau khi kết thúc lượt chỉ tải phiếu kết quả, không tải lại checklist", async () => {
  const user = userEvent.setup();
  const base = request.getMockImplementation()!;
  let closed = false;
  request.mockImplementation(async (path: string, init?: RequestInit) => {
    if (path === "/api/v1/visits/current/exam-queue-entry")
      return {
        ...(await base(path, init)),
        examStatus: closed ? "COMPLETED" : "IN_EXAMINATION",
      };
    if (path === "/api/v1/visits/current/imaging-orders") return { items: [] };
    if (path === "/api/v1/visits/current/laboratory-orders")
      return { items: [] };
    if (
      path.endsWith("/laboratory-results") ||
      path.endsWith("/clinic-services")
    )
      return { items: [] };
    if (path.endsWith("/icd10-codes")) return [];
    if (path === "/api/v1/visits/current/completion") {
      closed = true;
      return {};
    }
    if (path === "/api/v1/visits/current/result-sheets") return { items: [] };
    return base(path, init);
  });
  workspace(
    <VisitWorkspaceContent>
      <DoctorClinicalCockpit />
    </VisitWorkspaceContent>,
  );
  await user.click(
    await screen.findByRole("button", { name: "Kết thúc lượt khám" }),
  );
  await user.click(
    within(await screen.findByRole("alertdialog")).getByRole("button", {
      name: "Kết thúc lượt khám",
    }),
  );
  expect(
    await screen.findByRole("heading", { name: "Phiếu kết quả khám" }),
  ).toBeInTheDocument();
  const completion = request.mock.calls.findIndex(([path]) =>
    path.endsWith("/completion"),
  );
  const afterCompletion = request.mock.calls
    .slice(completion + 1)
    .map(([path]) => path);
  expect(afterCompletion).toContain("/api/v1/visits/current/result-sheets");
  expect(
    afterCompletion.filter(
      (path) => activeVisitApi.test(path) || path.endsWith("/medical-history"),
    ),
  ).toEqual([]);
});
it("issued prescription has read-only fields and no reissue/save action", () => {
  render(
    <PrescriptionForm
      visitId="current"
      initial={{ ...rx, status: "ISSUED", issuedAt: "2026-11-06T00:00:00Z" }}
      available
      locked={false}
      onSaved={vi.fn()}
    />,
  );
  expect(screen.getByText("Đã phát hành")).toBeInTheDocument();
  screen
    .getAllByRole("textbox")
    .forEach((input) => expect(input).toBeDisabled());
  expect(screen.getByRole("button", { name: /Xóa dòng/ })).toBeDisabled();
  expect(
    screen.queryByRole("button", { name: /Phát hành|Lưu nháp/ }),
  ).not.toBeInTheDocument();
});
it("partial form fails validation before backend call", async () => {
  render(
    <PrescriptionForm
      visitId="current"
      initial={null}
      available
      locked={false}
      onSaved={vi.fn()}
    />,
  );
  await userEvent.type(screen.getByLabelText("Tên thuốc"), "Medicine");
  await userEvent.click(screen.getByRole("button", { name: "Lưu nháp" }));
  expect(await screen.findByText(/Nhập đủ tên thuốc/)).toBeInTheDocument();
  expect(request).not.toHaveBeenCalled();
});
it("draft save retains returned version for issuance and locks immediately", async () => {
  request
    .mockResolvedValueOnce(dto)
    .mockResolvedValueOnce({ ...dto, version: 6 })
    .mockResolvedValueOnce({
      ...dto,
      version: 7,
      status: "ISSUED",
      issuedAt: "2026-11-06T00:00:00Z",
    });
  render(
    <PrescriptionForm
      visitId="current"
      initial={rx}
      available
      locked={false}
      onSaved={vi.fn()}
    />,
  );
  await userEvent.click(screen.getByRole("button", { name: "Lưu nháp" }));
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Phát hành đơn" })).toBeEnabled(),
  );
  await userEvent.click(screen.getByRole("button", { name: "Phát hành đơn" }));
  expect(await screen.findByText("Đã phát hành")).toBeInTheDocument();
  expect(JSON.parse(request.mock.calls[1][1].body).version).toBe(5);
  expect(JSON.parse(request.mock.calls[2][1].body).version).toBe(6);
  expect(
    screen.queryByRole("button", { name: /Phát hành/ }),
  ).not.toBeInTheDocument();
});
it("RecordsScreen uses Visit for past records and Patient for history/appointments", async () => {
  historyItems = [
    {
      visitId: "old",
      arrivedAt: "2026-08-01T00:00:00Z",
      examination: { diagnoses: [{ code: "M54.5", type: "PRIMARY" }] },
      advice: { homeCareAdvice: "Rest" },
      prescription: { id: "issued", issuedAt: "2026-08-01T00:00:00Z" },
      imagingResults: [
        { imagingType: "MRI", findingsText: "Released finding" },
      ],
      documents: [],
    },
  ];
  workspace(<RecordsScreen />);
  // CĐHA hiển thị tên loại và kết luận ở hai phần tử riêng, nên tìm từng phần.
  expect(await screen.findByText("MRI")).toBeInTheDocument();
  expect(screen.getByText("Released finding")).toBeInTheDocument();
  expect(screen.getByText(/M54.5.*1 đơn thuốc/)).toBeInTheDocument();
  expect(request).toHaveBeenCalledWith(
    "/api/v1/visits/current/past-medical-records?page=0&size=5",
    expect.anything(),
  );
  expect(request).toHaveBeenCalledWith(
    "/api/v1/patient-profiles/patient/medical-history",
    expect.anything(),
  );
  expect(
    request.mock.calls.some(([path]) =>
      path.includes("appointments?patientProfileId=patient"),
    ),
  ).toBe(true);
  expect(
    request.mock.calls.some(([path]) =>
      path.includes("visits/patient/past-medical"),
    ),
  ).toBe(false);
});
it("Past Records errors render alert/retry, never empty history", async () => {
  historyError = true;
  workspace(<RecordsScreen />);
  const section = await screen.findByRole("region", {
    name: "Hồ sơ bệnh án cũ",
  });
  expect(await within(section).findByRole("alert")).toBeInTheDocument();
  expect(
    within(section).queryByText(/chưa có lượt khám nào/),
  ).not.toBeInTheDocument();
  historyError = false;
  await userEvent.click(
    within(section).getByRole("button", { name: "Thử lại" }),
  );
  expect(
    await within(section).findByText(/chưa có lượt khám nào/),
  ).toBeInTheDocument();
});
it("TreatmentScreen accepts absent prescription and shows canonical fields", async () => {
  workspace(<TreatmentScreen />);
  expect(await screen.findByLabelText("Liều dùng")).toBeEnabled();
  expect(screen.getByLabelText("Tần suất")).toBeInTheDocument();
  expect(screen.queryByLabelText("Hàm lượng")).not.toBeInTheDocument();
});
it("TreatmentScreen renders issued prescription read-only", async () => {
  prescription = { ...dto, status: "ISSUED", issuedAt: "2026-11-06T00:00:00Z" };
  workspace(<TreatmentScreen />);
  expect(await screen.findByText("Đã phát hành")).toBeInTheDocument();
  expect(screen.getByLabelText("Tên thuốc")).toBeDisabled();
  expect(
    screen.queryByRole("button", { name: /Phát hành/ }),
  ).not.toBeInTheDocument();
});

it("thu gọn độc lập và giữ nguyên form khám khi mở lại, rồi cập nhật tóm tắt sau khi lưu", async () => {
  const user = userEvent.setup();
  const base = request.getMockImplementation()!;
  let examination = {
    ...(await base("/api/v1/visits/current/examination")),
    status: "DRAFT",
  };
  request.mockImplementation(async (path: string, init?: RequestInit) => {
    if (path.endsWith("/examination")) {
      if (init?.method === "PUT") {
        examination = {
          ...examination,
          ...JSON.parse(String(init.body)),
          version: 2,
        };
      }
      return examination;
    }
    if (path.endsWith("/icd10-codes"))
      return [{ code: "M54.5", name: "Đau thắt lưng", group: "M" }];
    if (path.endsWith("/laboratory-orders")) return { items: [] };
    if (path.endsWith("/medical-history"))
      return { ...(await base(path, init)), allergies: "Penicillin" };
    return base(path, init);
  });
  workspace(
    <>
      <VisitPatientHeader />
      <VisitWorkspaceContent>
        <ExaminationScreen />
        <TreatmentScreen />
      </VisitWorkspaceContent>
    </>,
  );
  const exam = within(await screen.findByRole("region", { name: "Khám bệnh" }));
  const treatment = within(
    screen.getByRole("region", { name: "Điều trị và đơn thuốc" }),
  );
  const reason = await exam.findByLabelText("Lý do bệnh nhân đến khám");
  const symptoms = exam.getByLabelText("Triệu chứng");
  expect(await treatment.findByLabelText("Tên thuốc")).toBeVisible();
  expect(reason).toBeVisible();
  await user.type(symptoms, " khi cúi");
  await user.click(exam.getByRole("button", { name: "Thu gọn Khám bệnh" }));
  expect(exam.getByText("Chưa lưu")).toBeVisible();
  await user.click(exam.getByRole("button", { name: "Mở rộng Khám bệnh" }));
  await user.clear(reason);
  await user.type(reason, "Đau lưng sau khi vận động");
  await user.click(exam.getByRole("button", { name: "Thu gọn Khám bệnh" }));

  expect(
    exam.getByRole("button", { name: "Mở rộng Khám bệnh" }),
  ).toHaveAttribute("aria-expanded", "false");
  expect(reason).toBeInTheDocument();
  expect(reason).not.toBeVisible();
  expect(treatment.getByLabelText("Tên thuốc")).toBeVisible();
  expect(exam.getByText("Lý do khám: Đau lưng sau khi vận động")).toBeVisible();
  expect(
    await exam.findByText("Chẩn đoán chính: M54.5 – Đau thắt lưng"),
  ).toBeVisible();
  expect(exam.getByText("Chưa lưu")).toBeVisible();
  expect(screen.getByRole("heading", { name: "Patient" })).toBeVisible();
  expect(screen.getByText("Penicillin")).toBeVisible();

  await user.click(exam.getByRole("button", { name: "Mở rộng Khám bệnh" }));
  expect(exam.getByLabelText("Lý do bệnh nhân đến khám")).toBe(reason);
  expect(reason).toHaveValue("Đau lưng sau khi vận động");
  expect(symptoms).toHaveValue("Pain khi cúi");
  expect(treatment.getByLabelText("Tên thuốc")).toBeVisible();
  await user.click(exam.getByRole("button", { name: "Lưu nháp" }));
  await user.click(exam.getByRole("button", { name: "Thu gọn Khám bệnh" }));
  await waitFor(() =>
    expect(exam.queryByText("Chưa lưu")).not.toBeInTheDocument(),
  );
  expect(exam.getByText("Lý do khám: Đau lưng sau khi vận động")).toBeVisible();
  expect(examination.version).toBe(2);
});

it("tóm tắt đơn và ngày tái khám, giữ lời dặn đang nhập khi lưu đơn", async () => {
  const user = userEvent.setup();
  const base = request.getMockImplementation()!;
  let advice: unknown;
  request.mockImplementation(async (path: string, init?: RequestInit) => {
    if (path.endsWith("/prescription") && init?.method === "PUT")
      prescription = dto;
    if (path.endsWith("/after-visit-advice")) {
      if (init?.method === "PUT") {
        advice = {
          ...JSON.parse(String(init.body)),
          examinationStatus: "COMPLETED",
          version: 1,
        };
      }
      if (advice) return advice;
    }
    return base(path, init);
  });
  workspace(<TreatmentScreen />);
  const treatment = within(
    screen.getByRole("region", { name: "Điều trị và đơn thuốc" }),
  );
  const date = await treatment.findByLabelText("Ngày tái khám dự kiến");
  await user.click(
    treatment.getByRole("button", { name: "Thu gọn Điều trị và đơn thuốc" }),
  );
  expect(treatment.getByText("Chưa có dữ liệu")).toBeVisible();
  await user.click(
    treatment.getByRole("button", { name: "Mở rộng Điều trị và đơn thuốc" }),
  );
  await user.click(treatment.getByRole("button", { name: "+2 tuần" }));
  const expectedDate = (date as HTMLInputElement).value
    .split("-")
    .reverse()
    .join("/");
  await user.type(treatment.getByLabelText("Tên thuốc"), line.medicine);
  await user.type(treatment.getByLabelText("Liều dùng"), line.dose);
  await user.type(treatment.getByLabelText("Tần suất"), line.frequency);
  await user.type(treatment.getByLabelText("Cách dùng"), line.usage);
  await user.click(
    treatment.getByRole("button", { name: "Thu gọn Điều trị và đơn thuốc" }),
  );
  expect(date).not.toBeVisible();
  expect(treatment.getByText("1 thuốc trong đơn")).toBeVisible();
  expect(treatment.getByText(`Tái khám: ${expectedDate}`)).toBeVisible();
  expect(treatment.getByText("Chưa lưu")).toBeVisible();
  await user.click(
    treatment.getByRole("button", { name: "Mở rộng Điều trị và đơn thuốc" }),
  );
  expect(treatment.getByLabelText("Tên thuốc")).toHaveValue(line.medicine);
  await user.click(treatment.getByRole("button", { name: "Lưu nháp" }));
  expect(await treatment.findByText("Bản nháp")).toBeVisible();
  expect(treatment.getByLabelText("Ngày tái khám dự kiến")).toBe(date);
  await user.click(treatment.getByRole("button", { name: "Lưu lời dặn" }));
  await user.click(
    treatment.getByRole("button", { name: "Thu gọn Điều trị và đơn thuốc" }),
  );
  await waitFor(() =>
    expect(treatment.queryByText("Chưa lưu")).not.toBeInTheDocument(),
  );
  expect(treatment.getByText("1 thuốc trong đơn")).toBeVisible();
  expect(treatment.getByText(`Tái khám: ${expectedDate}`)).toBeVisible();
  expect(advice).toMatchObject({
    followUpDate: expectedDate.split("/").reverse().join("-"),
  });
});

it("tóm tắt số chỉ định có kết quả và trạng thái lượt ở đúng điểm điều hướng", async () => {
  const user = userEvent.setup();
  const base = request.getMockImplementation()!;
  request.mockImplementation(async (path: string, init?: RequestInit) => {
    if (path.endsWith("/laboratory-orders"))
      return {
        items: [
          {
            orderId: "lab-1",
            serviceName: "Xét nghiệm 1",
            orderStatus: "RESULTS_AVAILABLE",
            paymentStatus: "PAID",
          },
          {
            orderId: "lab-2",
            serviceName: "Xét nghiệm 2",
            orderStatus: "ORDERED",
            paymentStatus: "PAID",
          },
        ],
      };
    if (/\/(imaging-orders|laboratory-results|clinic-services)$/.test(path))
      return { items: [] };
    return base(path, init);
  });
  const { container } = workspace(<DoctorClinicalCockpit />);
  expect(
    screen.getByRole("navigation", { name: "Điều hướng nhanh phần khám" }),
  ).toBeVisible();
  expect(
    screen.getByRole("link", { name: "Đến mục Cận lâm sàng" }),
  ).toHaveAttribute("href", "#paraclinical");
  for (const id of ["examination", "paraclinical", "treatment", "closing"]) {
    expect(container.querySelectorAll(`[id="${id}"]`)).toHaveLength(1);
  }
  const orders = screen.getByRole("region", { name: "Cận lâm sàng" });
  const closing = screen.getByRole("region", { name: "Hoàn tất lượt khám" });
  expect(orders).toHaveAttribute("id", "paraclinical");
  expect(closing).toHaveAttribute("id", "closing");
  expect(await within(orders).findByText("Xét nghiệm 1")).toBeVisible();
  await user.click(
    within(orders).getByRole("button", { name: "Thu gọn Cận lâm sàng" }),
  );
  await user.click(
    within(closing).getByRole("button", { name: "Thu gọn Hoàn tất lượt khám" }),
  );
  expect(within(orders).getByText("2 chỉ định, 1 đã có kết quả")).toBeVisible();
  expect(await within(closing).findByText("Đang khám")).toBeVisible();
});

it("đồng bộ mục điều hướng với hash và giữ form đang nhập khi chuyển mục", async () => {
  const user = userEvent.setup();
  const originalUrl = window.location.href;
  const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView");
  window.history.replaceState(window.history.state, "", "#paraclinical");

  try {
    workspace(<DoctorClinicalCockpit />);
    const nav = within(
      screen.getByRole("navigation", { name: "Điều hướng nhanh phần khám" }),
    );
    const paraclinical = nav.getByRole("link", { name: /Cận lâm sàng/ });
    const treatmentLink = nav.getByRole("link", { name: /Điều trị/ });
    expect(paraclinical).toHaveAttribute("aria-current", "location");
    expect(scrollIntoView.mock.contexts).toContain(
      screen.getByRole("region", { name: "Cận lâm sàng" }),
    );

    const treatment = within(
      screen.getByRole("region", { name: "Điều trị và đơn thuốc" }),
    );
    const medicine = await treatment.findByLabelText("Tên thuốc");
    await user.type(medicine, "Thuốc đang nhập");
    await user.click(
      treatment.getByRole("button", { name: "Thu gọn Điều trị và đơn thuốc" }),
    );

    await user.click(treatmentLink);
    await waitFor(() => {
      expect(window.location.hash).toBe("#treatment");
      expect(treatmentLink).toHaveAttribute("aria-current", "location");
    });
    expect(paraclinical).not.toHaveAttribute("aria-current");

    await user.click(
      screen.getByRole("link", { name: "Đến mục Cận lâm sàng" }),
    );
    await waitFor(() => {
      expect(window.location.hash).toBe("#paraclinical");
      expect(paraclinical).toHaveAttribute("aria-current", "location");
    });
    expect(treatmentLink).not.toHaveAttribute("aria-current");
    expect(medicine).not.toBeVisible();
    expect(treatment.getByText("Chưa lưu")).toBeVisible();

    await user.click(
      treatment.getByRole("button", { name: "Mở rộng Điều trị và đơn thuốc" }),
    );
    expect(medicine).toBeVisible();
    expect(medicine).toHaveValue("Thuốc đang nhập");
  } finally {
    window.history.replaceState(window.history.state, "", originalUrl);
    scrollIntoView.mockRestore();
  }
});

it("live readiness uses persisted Clinical orders and cannot mutate Visit", async () => {
  workspace(<ClosingScreen />);
  expect(
    await screen.findByText(
      /Phần khám còn điều kiện chưa đạt hoặc chưa kiểm tra được/,
    ),
  ).toBeInTheDocument();
  expect(
    screen.queryByText(/^Phần khám đã đủ điều kiện/),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: /Hoàn tất khám/ }),
  ).not.toBeInTheDocument();
  // Điều kiện chưa đạt: nút kết thúc có mặt nhưng bị khóa.
  expect(
    screen.getByRole("button", { name: "Kết thúc lượt khám" }),
  ).toBeDisabled();
  expect(
    request.mock.calls.some(
      ([, init]) => init?.method && init.method !== "GET",
    ),
  ).toBe(false);
});
it("ready demo checklist lets the doctor finish the visit; the visit stays open until then", async () => {
  apiMode.demo = true;
  await doctorDemoApi.saveExamination(
    "demo-visit-1",
    {
      reasonForVisit: "Pain",
      symptoms: "Pain",
      examinationFindings: "Finding",
      injuryBodySite: "Thắt lưng",
      injurySide: "LEFT",
      injuryMechanism: "Ngã",
      injuryDescription: "Đau lan xuống chân",
      treatmentDirections: ["PHYSICAL_THERAPY"],
      diagnoses: [{ code: "M54.5", type: "PRIMARY" }],
    },
    "complete",
  );
  render(
    <VisitWorkspaceProvider visitId="demo-visit-1">
      <ClosingScreen />
    </VisitWorkspaceProvider>,
  );
  expect(
    await screen.findByText(
      /^Phần khám đã đủ điều kiện\. Bác sĩ có thể kết thúc/,
    ),
  ).toBeInTheDocument();
  // Lưu khám hoàn tất đưa lượt sang đang khám (demo); đủ điều kiện thì bác sĩ kết thúc được.
  expect(
    screen.getByRole("button", { name: "Kết thúc lượt khám" }),
  ).toBeEnabled();
  expect((await doctorDemoApi.getVisitContext("demo-visit-1")).status).not.toBe(
    "COMPLETED",
  );
});
