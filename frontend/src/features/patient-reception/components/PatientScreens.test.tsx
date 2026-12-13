import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { apiRequest } from "@/lib/api/client";
import { ApiError } from "@/lib/api/apiError";
import { todayIsoDate } from "@/lib/format/formatDate";
import { ReceptionProvider } from "./ReceptionProvider";
import { PatientSearchScreen } from "./PatientScreens";

vi.mock("@/lib/api/client", () => ({ apiRequest: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const detail = {
  patientProfileId: "p1",
  fullName: "Nguyễn An",
  phoneCanonical: "0900000001",
  dateOfBirth: "1990-01-01",
  phoneOwnerType: "PATIENT",
  gender: "MALE",
  address: "Hà Nội",
  nationalId: null,
  identityDocumentType: null,
  version: 3,
};

type Step =
  { type: "resolve"; value: unknown } | { type: "reject"; error: unknown };

let profileSteps: Step[] = [];

function setupApiMock({
  appointments = [],
  visits = [],
  steps = [],
}: {
  appointments?: unknown[];
  visits?: unknown[];
  steps?: Step[];
} = {}) {
  profileSteps = [...steps];
  vi.mocked(apiRequest).mockImplementation((path) => {
    if (path.startsWith("/api/v1/appointments")) {
      return Promise.resolve({
        items: appointments,
        page: 0,
        size: 100,
        totalElements: appointments.length,
        totalPages: 1,
      });
    }
    if (path.startsWith("/api/v1/visits")) {
      return Promise.resolve({
        page: 0,
        hasMore: false,
        items: visits,
      });
    }
    const next = profileSteps.shift();
    if (!next) {
      return Promise.reject(new Error(`Unexpected apiRequest: ${path}`));
    }
    return next.type === "resolve"
      ? Promise.resolve(next.value)
      : Promise.reject(next.error);
  });
}

function profileCalls() {
  return vi
    .mocked(apiRequest)
    .mock.calls.filter(
      ([path]) =>
        !path.startsWith("/api/v1/appointments") &&
        !path.startsWith("/api/v1/visits"),
    );
}

beforeEach(() => {
  vi.resetAllMocks();
  setupApiMock();
});

function fill() {
  for (const [label, value] of [
    ["Họ và tên *", "Nguyễn An"],
    ["Ngày sinh *", "1990-01-01"],
    ["Số điện thoại *", "0900000001"],
    ["Địa chỉ *", "Hà Nội"],
  ])
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
}
describe("hồ sơ bệnh nhân live", () => {
  it("tự động tổng hợp và hiển thị Bệnh nhân hôm nay (khử trùng theo patientProfileId)", async () => {
    const today = todayIsoDate();
    setupApiMock({
      visits: [
        {
          visitId: "v-1",
          patientId: "p1",
          patientName: "Nguyễn An",
          patientCode: "BN-000001",
          status: "WAITING",
          arrivedAt: `${today}T08:15:00+07:00`,
        },
        {
          visitId: "v-old",
          patientId: "p-old",
          patientName: "Bệnh nhân hôm qua",
          patientCode: "BN-000099",
          status: "CLOSED",
          arrivedAt: "2020-01-01T08:00:00+07:00",
        },
      ],
      appointments: [
        {
          id: "a-1",
          patientProfileId: "p1",
          patientCode: "BN-000001",
          patientName: "Nguyễn An",
          serviceId: "s-1",
          serviceName: "Khám tổng quát",
          servicePrice: 200000,
          doctorId: "d-1",
          doctorDisplayName: "BS Minh",
          status: "BOOKED",
          startTime: `${today}T09:00:00+07:00`,
          visitId: null,
          examFeePaid: true,
        },
        {
          id: "a-2",
          patientProfileId: "p2",
          patientCode: "BN-000002",
          patientName: "Trần Bình",
          serviceId: "s-1",
          serviceName: "Khám mắt",
          servicePrice: 200000,
          doctorId: "d-1",
          doctorDisplayName: "BS Minh",
          status: "BOOKED",
          startTime: `${today}T10:30:00+07:00`,
          visitId: null,
          examFeePaid: false,
        },
      ],
      steps: [{ type: "resolve", value: detail }],
    });

    render(
      <ReceptionProvider>
        <PatientSearchScreen />
      </ReceptionProvider>,
    );

    expect(screen.getByText("Bệnh nhân hôm nay")).toBeInTheDocument();
    expect(await screen.findByText("Nguyễn An")).toBeInTheDocument();
    expect(screen.getByText("Trần Bình")).toBeInTheDocument();
    expect(screen.queryByText("Bệnh nhân hôm qua")).not.toBeInTheDocument();
    // Khử trùng p1: chỉ còn 2 bệnh nhân hôm nay (1 nút Mở hồ sơ cho Nguyễn An, 1 cho Trần Bình).
    expect(screen.getAllByRole("button", { name: "Mở hồ sơ" })).toHaveLength(2);
    expect(apiRequest).toHaveBeenCalledWith(
      expect.stringContaining(`/api/v1/appointments?from=${today}&to=${today}`),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(apiRequest).toHaveBeenCalledWith(
      "/api/v1/visits?page=0&size=50",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );

    fireEvent.click(screen.getAllByRole("button", { name: "Mở hồ sơ" })[0]);
    await screen.findByRole("dialog", { name: "Nguyễn An" });
  });

  it("kiểm tra trùng, tạo rồi đọc hồ sơ vừa lưu", async () => {
    setupApiMock({
      steps: [
        { type: "resolve", value: { items: [] } },
        { type: "resolve", value: detail },
        { type: "resolve", value: detail },
      ],
    });
    render(
      <ReceptionProvider>
        <PatientSearchScreen />
      </ReceptionProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Tạo hồ sơ" }));
    fill();
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Tạo hồ sơ",
      }),
    );
    await screen.findByRole("dialog", { name: "Nguyễn An" });
    expect(profileCalls()[0][0]).toContain("/api/v1/patient-profiles/matches?");
    expect(apiRequest).toHaveBeenCalledWith(
      "/api/v1/patient-profiles",
      expect.objectContaining({
        method: "POST",
        body: expect.stringContaining('"phoneOwnerType":"PATIENT"'),
      }),
    );
    expect(apiRequest).toHaveBeenCalledWith("/api/v1/patient-profiles/p1");
    expect(screen.queryByText(/dị ứng|tiền sử/i)).not.toBeInTheDocument();
  });
  it("không tạo khi tìm thấy hồ sơ trùng", async () => {
    setupApiMock({
      steps: [{ type: "resolve", value: { items: [detail] } }],
    });
    render(
      <ReceptionProvider>
        <PatientSearchScreen />
      </ReceptionProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Tạo hồ sơ" }));
    fill();
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Tạo hồ sơ",
      }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Chưa xác định được đúng hồ sơ",
    );
    expect(profileCalls()).toHaveLength(1);
    expect(
      screen.getByRole("button", { name: /Dùng hồ sơ Nguyễn An/ }),
    ).toBeInTheDocument();
  });
  it.each([
    [
      new ApiError(409, { errorCode: "MSG-18" }),
      "Hồ sơ bệnh nhân đã tồn tại",
      "Tìm và mở hồ sơ hiện có",
    ],
    [
      new ApiError(503, { errorCode: "DEPENDENCY_UNAVAILABLE" }),
      "Hệ thống đang bận",
      "Kiểm tra lại hồ sơ hiện có trước khi thử lưu lại",
    ],
    [
      new ApiError(500, { errorCode: "MSG-04" }),
      "Không thể hoàn tất yêu cầu",
      "Vui lòng thử lại sau",
    ],
  ])(
    "hiển thị hướng xử lý khi POST trả về %s",
    async (error, message, action) => {
      setupApiMock({
        steps: [
          { type: "resolve", value: { items: [] } },
          { type: "reject", error },
        ],
      });
      render(
        <ReceptionProvider>
          <PatientSearchScreen />
        </ReceptionProvider>,
      );
      fireEvent.click(screen.getByRole("button", { name: "Tạo hồ sơ" }));
      fill();
      const dialog = within(screen.getByRole("dialog"));
      const submit = dialog.getByRole("button", { name: "Tạo hồ sơ" });
      fireEvent.click(submit);

      const alert = await dialog.findByRole("alert");
      expect(alert).toHaveTextContent(message);
      expect(alert).toHaveTextContent(action);
      expect(dialog.getByLabelText("Họ và tên *")).toHaveValue("Nguyễn An");
      expect(submit).toBeEnabled();
      expect(profileCalls()).toHaveLength(2);
      expect(profileCalls()[1][0]).toBe("/api/v1/patient-profiles");
      expect(profileCalls()[1][1]).toEqual(
        expect.objectContaining({ method: "POST" }),
      );
    },
  );
  it("giữ hướng dẫn xác minh khi yêu cầu tìm hồ sơ trả về MSG-18", async () => {
    setupApiMock({
      steps: [
        { type: "reject", error: new ApiError(409, { errorCode: "MSG-18" }) },
      ],
    });
    render(
      <ReceptionProvider>
        <PatientSearchScreen />
      </ReceptionProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Tạo hồ sơ" }));
    fill();
    const dialog = within(screen.getByRole("dialog"));
    fireEvent.click(dialog.getByRole("button", { name: "Tạo hồ sơ" }));

    expect(await dialog.findByRole("alert")).toHaveTextContent(
      "Chưa xác định được đúng hồ sơ",
    );
    expect(profileCalls()).toHaveLength(1);
  });
  it("đọc chi tiết và cập nhật cùng phiên bản", async () => {
    setupApiMock({
      steps: [
        { type: "resolve", value: { content: [detail] } },
        { type: "resolve", value: detail },
        { type: "resolve", value: { ...detail, version: 4 } },
        { type: "resolve", value: { ...detail, version: 4 } },
      ],
    });
    render(
      <ReceptionProvider>
        <PatientSearchScreen />
      </ReceptionProvider>,
    );
    fireEvent.change(
      screen.getByLabelText("Tên, số điện thoại hoặc mã bệnh nhân"),
      { target: { value: "An" } },
    );
    fireEvent.click(screen.getByRole("button", { name: "Tìm bệnh nhân" }));
    fireEvent.click(await screen.findByRole("button", { name: "Mở hồ sơ" }));
    await screen.findByRole("dialog", { name: "Nguyễn An" });
    fireEvent.click(screen.getByRole("button", { name: "Sửa thông tin" }));
    fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }));
    await waitFor(() =>
      expect(apiRequest).toHaveBeenCalledWith(
        "/api/v1/patient-profiles/p1",
        expect.objectContaining({
          method: "PUT",
          body: expect.stringContaining('"version":3'),
        }),
      ),
    );
  });
  it("hiển thị MSG-17 khi backend từ chối dữ liệu", async () => {
    setupApiMock({
      steps: [{ type: "reject", error: new ApiError(422) }],
    });
    render(
      <ReceptionProvider>
        <PatientSearchScreen />
      </ReceptionProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Tạo hồ sơ" }));
    fill();
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Tạo hồ sơ",
      }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Thông tin hồ sơ chưa hợp lệ",
    );
  });
  it("đánh dấu từng ô sai và xóa lỗi khi sửa ô đó", () => {
    render(
      <ReceptionProvider>
        <PatientSearchScreen />
      </ReceptionProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Tạo hồ sơ" }));
    fill();
    const dialog = within(screen.getByRole("dialog"));
    for (const [label, value] of [
      ["Ngày sinh *", "2099-01-01"],
      ["Số điện thoại *", "123"],
      ["Số định danh / hộ chiếu", "1234567890"],
      ["Email", "a"],
    ])
      fireEvent.change(dialog.getByLabelText(label), { target: { value } });
    fireEvent.click(dialog.getByRole("button", { name: "Tạo hồ sơ" }));

    for (const label of [
      "Ngày sinh *",
      "Số điện thoại *",
      "Loại giấy tờ",
      "Email",
      "Chủ email",
    ]) {
      const input = dialog.getByLabelText(label);
      expect(input).toHaveAttribute("aria-invalid", "true");
      expect(input).toHaveAccessibleDescription(/.+/);
    }
    expect(profileCalls()).toHaveLength(0);

    const email = dialog.getByLabelText("Email");
    fireEvent.change(email, { target: { value: "" } });
    expect(email).toHaveAttribute("aria-invalid", "false");
    expect(dialog.getByLabelText("Chủ email")).toHaveAttribute(
      "aria-invalid",
      "false",
    );
    expect(dialog.getByLabelText("Ngày sinh *")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  });

  it("gửi email cùng chủ email khi tạo hồ sơ và hiển thị trong chi tiết", async () => {
    const withEmail = {
      ...detail,
      email: "an@example.com",
      emailOwnerType: "PATIENT" as const,
      hasAccount: false,
    };
    setupApiMock({
      steps: [
        { type: "resolve", value: { items: [] } },
        { type: "resolve", value: withEmail },
        { type: "resolve", value: withEmail },
      ],
    });
    render(
      <ReceptionProvider>
        <PatientSearchScreen />
      </ReceptionProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Tạo hồ sơ" }));
    fill();
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "an@example.com" },
    });
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Tạo hồ sơ",
      }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Chọn chủ email của địa chỉ đã nhập.",
    );
    fireEvent.change(screen.getByLabelText("Chủ email"), {
      target: { value: "PATIENT" },
    });
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Tạo hồ sơ",
      }),
    );
    await screen.findByRole("dialog", { name: "Nguyễn An" });
    expect(apiRequest).toHaveBeenCalledWith(
      "/api/v1/patient-profiles",
      expect.objectContaining({
        method: "POST",
        body: expect.stringContaining('"email":"an@example.com"'),
      }),
    );
    expect(screen.getByText("an@example.com (Bệnh nhân)")).toBeInTheDocument();
  });
  it("khóa trường email và chủ email khi sửa hồ sơ đã gắn tài khoản", async () => {
    const linked = {
      ...detail,
      email: "an@example.com",
      emailOwnerType: "PATIENT" as const,
      hasAccount: true,
    };
    setupApiMock({
      steps: [
        { type: "resolve", value: { content: [linked] } },
        { type: "resolve", value: linked },
      ],
    });
    render(
      <ReceptionProvider>
        <PatientSearchScreen />
      </ReceptionProvider>,
    );
    fireEvent.change(
      screen.getByLabelText("Tên, số điện thoại hoặc mã bệnh nhân"),
      { target: { value: "An" } },
    );
    fireEvent.click(screen.getByRole("button", { name: "Tìm bệnh nhân" }));
    fireEvent.click(await screen.findByRole("button", { name: "Mở hồ sơ" }));
    await screen.findByRole("dialog", { name: "Nguyễn An" });
    fireEvent.click(screen.getByRole("button", { name: "Sửa thông tin" }));
    expect(screen.getByLabelText("Email")).toBeDisabled();
    expect(screen.getByLabelText("Chủ email")).toBeDisabled();
  });
});
