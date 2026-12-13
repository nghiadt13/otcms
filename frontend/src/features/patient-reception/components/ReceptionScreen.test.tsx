import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ReceptionProvider } from "./ReceptionProvider";
import { ReceptionScreen } from "./ReceptionScreen";
import { resetReceptionMock } from "../api/receptionApi";
import { createReceptionSeed } from "../api/receptionSeed";

const navigation = vi.hoisted(() => ({ query: "" }));
const mockData = vi.hoisted(() => ({
  unpaidItems: [] as unknown[],
  paymentRecords: [] as unknown[],
  lastPaymentsPath: "",
  emptyPatientSearch: false,
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(navigation.query),
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn() },
}));
// Hồ sơ bệnh nhân đã nối API thật: chỉ giả lập URL /api/v1/patient-profiles, URL khác đi đường cũ.
vi.mock("@/lib/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/client")>();
  const minhAnh = {
    patientProfileId: "BN0001",
    fullName: "Nguyễn Minh Anh",
    phoneCanonical: "0900000001",
    dateOfBirth: "1992-04-15",
    phoneOwnerType: "PATIENT",
    gender: "FEMALE",
    address: "Thái Nguyên",
    nationalId: null,
    identityDocumentType: null,
    version: 1,
  };
  const invoice = {
    id: "inv-1",
    invoiceNumber: "INV-1",
    appointmentId: "a1",
    visitId: null,
    status: "OPEN",
    totalAmount: 200000,
    paidAmount: 0,
    outstandingBalance: 200000,
    issuedAt: "2026-11-17",
    items: [
      {
        id: "item-1",
        lineNumber: 1,
        serviceId: null,
        description: "Phí khám",
        quantity: 1,
        unitPrice: 200000,
        lineTotal: 200000,
        status: "PENDING",
      },
    ],
  };
  const receipt = {
    id: "pay-1",
    receiptNumber: "RC-1",
    invoiceId: "inv-1",
    invoiceNumber: "INV-1",
    patientProfileId: "BN0001",
    patientName: "Nguyễn Minh Anh",
    amount: 200000,
    currency: "VND",
    method: "CASH",
    channel: "COUNTER",
    confirmedAt: "2026-11-17T08:00:00Z",
    receivedByName: null,
    providerTransactionReference: null,
    items: [
      {
        itemId: "item-1",
        lineNumber: 1,
        description: "Phí khám",
        quantity: 1,
        unitPrice: 200000,
        lineTotal: 200000,
        status: "PAID",
        refundReason: null,
      },
    ],
  };
  return {
    ...actual,
    apiRequest: (path: `/api/v1/${string}`, init?: RequestInit) => {
      if (path.startsWith("/api/v1/invoice-items/unpaid"))
        return Promise.resolve({
          items: mockData.unpaidItems,
          page: 0,
          size: 100,
          totalItems: mockData.unpaidItems.length,
          totalPages: 1,
        });
      if (path.startsWith("/api/v1/payments?")) {
        mockData.lastPaymentsPath = path;
        return Promise.resolve({
          items: mockData.paymentRecords,
          page: 0,
          size: 20,
          totalItems: mockData.paymentRecords.length,
          totalPages: 1,
        });
      }
      if (path.startsWith("/api/v1/reception/patients/BN0001/billing?"))
        return Promise.resolve({
          patientProfileId: "BN0001",
          patientName: "Nguyễn Minh Anh",
          invoices: {
            items: [invoice],
            page: 0,
            size: 20,
            totalItems: 1,
            totalPages: 1,
          },
        });
      if (path === "/api/v1/invoices/inv-1/counter-payments") {
        expect(JSON.parse(String(init?.body))).toEqual({
          itemIds: ["item-1"],
          method: "CASH",
        });
        return Promise.resolve({ id: "pay-1" });
      }
      if (path === "/api/v1/payments/pay-1/receipt")
        return Promise.resolve(receipt);
      if (!path.startsWith("/api/v1/patient-profiles"))
        return actual.apiRequest(path, init);
      if (path.startsWith("/api/v1/patient-profiles?"))
        return Promise.resolve({
          content: mockData.emptyPatientSearch ? [] : [minhAnh],
        });
      if (path === "/api/v1/patient-profiles/BN0001")
        return Promise.resolve(minhAnh);
      return Promise.reject(new Error(`Unexpected request: ${path}`));
    },
  };
});
beforeEach(() => {
  navigation.query = "";
  mockData.unpaidItems = [];
  mockData.paymentRecords = [];
  mockData.lastPaymentsPath = "";
  mockData.emptyPatientSearch = false;
  resetReceptionMock(createReceptionSeed("2026-10-24"));
});
function mount(
  section: Parameters<typeof ReceptionScreen>[0]["section"],
  notificationsComponent?: Parameters<
    typeof ReceptionScreen
  >[0]["notificationsComponent"],
) {
  return render(
    <ReceptionProvider>
      <ReceptionScreen
        section={section}
        notificationsComponent={notificationsComponent}
      />
    </ReceptionProvider>,
  );
}

function NotificationsStub() {
  return <h1>Thông báo</h1>;
}

describe("receptionist screens with real mock adapter", () => {
  it("renders the notifications screen supplied by route composition", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_RECEPTION_DEMO", "");
    try {
      mount("notifications", NotificationsStub);
      expect(
        await screen.findByRole("heading", { name: "Thông báo" }),
      ).toBeInTheDocument();
    } finally {
      vi.unstubAllEnvs();
    }
  });
  it("searches by phone alone and reveals administrative details only", async () => {
    mount("patients");
    await screen.findByRole("heading", { name: "Hồ sơ bệnh nhân" });
    fireEvent.change(
      screen.getByLabelText("Tên, số điện thoại hoặc mã bệnh nhân"),
      {
        target: { value: "0900000001" },
      },
    );
    fireEvent.click(screen.getByRole("button", { name: "Tìm bệnh nhân" }));
    expect(await screen.findByText("Nguyễn Minh Anh")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Mở hồ sơ" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getAllByText("Chưa cung cấp")).toHaveLength(2);
    expect(
      within(dialog).queryByText(/dị ứng|tiền sử/i),
    ).not.toBeInTheDocument();
  });
  it("records cash only after explicit confirmation and shows an immutable receipt", async () => {
    const user = userEvent.setup();
    mount("payments");
    await screen.findByRole("heading", { name: "Thu phí tại quầy" });
    await user.type(
      screen.getByLabelText("Tên hoặc số điện thoại"),
      "0900000001",
    );
    await user.click(
      await screen.findByRole("button", { name: /Nguyễn Minh Anh/ }),
    );
    await user.click(await screen.findByRole("button", { name: "Thu tiền" }));
    const dialog = await screen.findByRole("dialog", {
      name: "Thu tiền tại quầy",
    });
    expect(
      within(dialog).getByRole("checkbox", { name: /Phí khám/ }),
    ).toBeChecked();
    expect(
      within(dialog).getByRole("button", { name: "Xác nhận thu tiền" }),
    ).toBeDisabled();
    await user.click(
      within(dialog).getByRole("checkbox", { name: /Đã nhận tiền/ }),
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Xác nhận thu tiền" }),
    );
    const receipt = await screen.findByRole("dialog", {
      name: "Biên lai thu tiền",
    });
    expect(await within(receipt).findByText("RC-1")).toBeInTheDocument();
    expect(within(receipt).getByText("Phí khám")).toBeInTheDocument();
    expect(within(receipt).queryByRole("textbox")).not.toBeInTheDocument();
  });
  it("leaves notifications empty when route composition omits the screen", () => {
    const { container } = mount("notifications");
    expect(container).toBeEmptyDOMElement();
  });
  it("loads unpaid items grouped by invoice by default and returns from patient billing", async () => {
    const user = userEvent.setup();
    mockData.unpaidItems = [
      {
        itemId: "item-1",
        invoiceId: "inv-1",
        invoiceNumber: "INV-1",
        patientProfileId: "BN0001",
        patientName: "Nguyễn Minh Anh",
        sourceType: "CLINICAL_ROUND",
        visitId: "v-1",
        appointmentId: null,
        serviceId: null,
        description: "Phí khám",
        quantity: 1,
        unitPrice: 200000,
        lineTotal: 200000,
        status: "PENDING",
        orderedAt: "2026-11-17T08:00:00Z",
      },
      {
        itemId: "item-2",
        invoiceId: "inv-1",
        invoiceNumber: "INV-1",
        patientProfileId: "BN0001",
        patientName: "Nguyễn Minh Anh",
        sourceType: "CLINICAL_ROUND",
        visitId: "v-1",
        appointmentId: null,
        serviceId: null,
        description: "Xét nghiệm máu",
        quantity: 1,
        unitPrice: 150000,
        lineTotal: 150000,
        status: "PENDING",
        orderedAt: "2026-11-17T08:05:00Z",
      },
    ];
    mount("payments");
    expect(await screen.findByText("INV-1")).toBeInTheDocument();
    expect(screen.getByText("1 hóa đơn chờ thu")).toBeInTheDocument();
    expect(screen.getByText("Xét nghiệm máu")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Xem hóa đơn" }));
    expect(
      await screen.findByRole("button", { name: "Quay lại danh sách chờ thu" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Xóa" })).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Quay lại danh sách chờ thu" }),
    );
    expect(await screen.findByText("INV-1")).toBeInTheDocument();
  });
  it("shows empty state in patient picker and filters payment history by sourceType", async () => {
    const user = userEvent.setup();
    mockData.emptyPatientSearch = true;
    mockData.paymentRecords = [
      {
        id: "pay-1",
        invoiceId: "inv-1",
        patientId: "BN0001",
        patientCode: "BN-000001",
        invoiceNumber: "INV-100",
        sourceType: "APPOINTMENT",
        amount: 200000,
        currency: "VND",
        channel: "COUNTER",
        confirmedAt: "2026-11-17T08:00:00Z",
      },
    ];
    mount("payment-history");
    expect(await screen.findByText("INV-100")).toBeInTheDocument();
    expect(screen.getByText("BN-000001")).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: "Loại hóa đơn" }),
    ).toBeInTheDocument();

    await user.selectOptions(
      screen.getByLabelText("Loại hóa đơn"),
      "CLINICAL_ROUND",
    );
    expect(mockData.lastPaymentsPath).toContain("sourceType=CLINICAL_ROUND");

    await user.type(
      screen.getByLabelText("Tên hoặc số điện thoại"),
      "Không tồn tại",
    );
    expect(
      await screen.findByText("Không tìm thấy bệnh nhân phù hợp"),
    ).toBeInTheDocument();
  });
});
