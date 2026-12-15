import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/apiError";
import type { AvailabilitySlotDto } from "../../api/bookingLiveMapping";
import type { PaymentRenderer } from "../../types/booking";
import { BookingFlow } from "./BookingFlow";

const apiRequest = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", () => ({ apiRequest }));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

const patient = {
  id: "profile-1",
  fullName: "Nguyễn Văn An",
  dateOfBirth: null,
  relationship: null,
};
const paidService = { id: "svc-paid", name: "Khám cột sống", price: 250000 };
const freeService = { id: "svc-free", name: "Khám gối", price: 0 };
const doctorA = { doctorId: "doc-a", doctorDisplayName: "Bác sĩ Hà" };
const doctorB = { doctorId: "doc-b", doctorDisplayName: "Bác sĩ Minh" };
const doctorC = { doctorId: "doc-c", doctorDisplayName: "Bác sĩ Bình" };
const firstDay = "Thứ ba 27/10";
const secondDay = "Thứ tư 28/10";
const noAvailability =
  "Hiện chưa có lịch khám phù hợp. Vui lòng chọn bác sĩ hoặc dịch vụ khác.";
const paidSlots = [
  { ...doctorA, startTime: "2026-10-27T01:00:00Z" },
  { ...doctorB, startTime: "2026-10-27T06:30:00Z" },
  { ...doctorB, startTime: "2026-10-28T02:00:00Z" },
];
const freeSlots = [{ ...doctorC, startTime: "2026-10-28T03:00:00Z" }];

let fetchSlots: (
  serviceId: string | null,
  signal: AbortSignal,
) => Promise<{ slots: AvailabilitySlotDto[] }>;
let book: (request: {
  patientProfileId: string;
  serviceId: string;
  doctorId: string;
  startTime: string;
}) => unknown;

beforeEach(() => {
  vi.setSystemTime(new Date("2026-10-27T07:00:00+07:00"));
  fetchSlots = async (serviceId) => ({
    slots: serviceId === paidService.id ? paidSlots : freeSlots,
  });
  book = vi.fn((request) => ({ ...request, id: "apt-1", status: "CONFIRMED" }));
  apiRequest.mockReset();
  apiRequest.mockImplementation(async (path: string, init?: RequestInit) => {
    const url = new URL(path, "http://localhost");
    if (url.pathname === "/api/v1/clinic-services")
      return { items: [paidService, freeService] };
    if (url.pathname === "/api/v1/appointments/availability")
      return fetchSlots(
        url.searchParams.get("serviceId"),
        init?.signal as AbortSignal,
      );
    if (url.pathname === "/api/v1/appointments" && init?.method === "POST")
      return book(JSON.parse(String(init.body)));
    throw new Error(`Unexpected API request ${path}`);
  });
});

afterEach(() => vi.setSystemTime(vi.getRealSystemTime()));

const nextButton = () => screen.getByRole("button", { name: "Tiếp tục" });
const doctorOption = (name: string) => screen.getByRole("radio", { name });
const dateOptions = () =>
  within(screen.getByRole("group", { name: "Ngày khám" }));
const openDay = (name: string) => dateOptions().getByRole("button", { name });
const time = (name: string) => screen.getByRole("button", { name });
const submitButton = () =>
  screen.getByRole("button", { name: "Đặt lịch khám" });

async function startBooking(renderPayment?: PaymentRenderer) {
  const user = userEvent.setup();
  const onBooked = vi.fn();
  render(
    <BookingFlow
      variant="patient"
      patients={[patient]}
      onBooked={onBooked}
      renderPayment={renderPayment}
    />,
  );
  await user.click(nextButton());
  await user.click(await screen.findByRole("radio", { name: /Khám cột sống/ }));
  return { user, onBooked };
}

async function reviewBooking(user: ReturnType<typeof userEvent.setup>) {
  await user.click(nextButton());
  expect(submitButton()).toBeDisabled();
  await user.type(
    screen.getByRole("textbox", { name: "Lý do khám" }),
    "Đau gối",
  );
}

async function reviewAndBook(user: ReturnType<typeof userEvent.setup>) {
  await reviewBooking(user);
  await user.click(submitButton());
}

describe("Patient booking availability", () => {
  it("hiển thị giờ từ mọi ca trong ngày và gửi đúng ca của giờ đã chọn", async () => {
    fetchSlots = async () => ({
      slots: [
        { ...doctorA, startTime: "2026-10-27T01:00:00Z", shiftId: "morning" },
        { ...doctorA, startTime: "2026-10-27T06:30:00Z", shiftId: "afternoon" },
      ],
    });
    const { user } = await startBooking();
    await user.click(await screen.findByRole("radio", { name: "Bác sĩ Hà" }));
    expect(time("08:00")).toBeEnabled();
    expect(time("13:30")).toBeEnabled();
    expect(screen.queryByText("Chọn ca làm việc")).toBeNull();
    await user.click(time("13:30"));
    await reviewAndBook(user);
    expect(book).toHaveBeenCalledWith(
      expect.objectContaining({ shiftId: "afternoon" }),
    );
  });

  it("chọn bác sĩ trước ngày và giờ, chỉ thấy giờ của bác sĩ đó", async () => {
    const { user } = await startBooking();
    const doctor = await screen.findByRole("radio", { name: "Bác sĩ Hà" });
    const doctorGroup = within(
      screen.getByRole("radiogroup", { name: "Bác sĩ khám" }),
    );
    expect(doctorGroup.getAllByRole("radio")).toEqual([
      doctor,
      doctorOption("Bác sĩ Minh"),
    ]);
    expect(doctorGroup.queryByRole("radio", { checked: true })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Ngày khám" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Giờ khám" })).toBeNull();
    expect(nextButton()).toBeDisabled();
    await user.click(nextButton());
    expect(book).not.toHaveBeenCalled();

    await user.click(doctor);
    expect(doctor).toBeChecked();
    expect(
      doctor.compareDocumentPosition(openDay(firstDay)) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(dateOptions().queryByText(/còn giờ|hết giờ/i)).toBeNull();
    expect(dateOptions().getAllByRole("button")).toEqual([openDay(firstDay)]);
    expect(openDay(firstDay)).toHaveAttribute("aria-pressed", "true");
    expect(
      within(screen.getByRole("group", { name: "Buổi sáng" })).getByRole(
        "button",
        { name: "08:00" },
      ),
    ).toBeEnabled();
    expect(screen.queryByRole("button", { name: "13:30" })).toBeNull();
    await user.click(time("08:00"));
    await user.click(nextButton());
    expect(screen.getByText("Bác sĩ Hà")).toBeInTheDocument();
    expect(screen.getByText("Thứ ba 27/10/2026 lúc 08:00")).toBeInTheDocument();
    expect(screen.getByText(paidService.name)).toBeInTheDocument();
  });

  it("đổi bác sĩ và ngày nhanh, xóa giờ đã chọn và lọc lại theo lựa chọn cuối", async () => {
    const { user } = await startBooking();
    await user.click(await screen.findByRole("radio", { name: "Bác sĩ Hà" }));
    await user.click(time("08:00"));
    await user.click(doctorOption("Bác sĩ Minh"));
    expect(openDay(firstDay)).toHaveAttribute("aria-pressed", "true");
    expect(nextButton()).toBeDisabled();
    expect(time("13:30")).toHaveAttribute("aria-pressed", "false");
    await user.click(openDay(secondDay));
    await user.click(time("09:00"));
    await user.click(doctorOption("Bác sĩ Hà"));
    expect(dateOptions().getAllByRole("button")).toEqual([openDay(firstDay)]);
    expect(openDay(firstDay)).toHaveAttribute("aria-pressed", "true");
    expect(time("08:00")).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByRole("button", { name: "09:00" })).toBeNull();
    expect(nextButton()).toBeDisabled();
    await user.click(doctorOption("Bác sĩ Minh"));
    expect(nextButton()).toBeDisabled();
    expect(openDay(firstDay)).toHaveAttribute("aria-pressed", "true");
    await user.click(openDay(secondDay));
    await user.click(openDay(firstDay));
    expect(screen.queryByRole("button", { name: "08:00" })).toBeNull();
    expect(
      within(screen.getByRole("group", { name: "Buổi chiều" })).getByRole(
        "button",
        { name: "13:30" },
      ),
    ).toBeEnabled();
    expect(screen.queryByRole("button", { name: "09:00" })).toBeNull();
    expect(
      apiRequest.mock.calls.filter(([path]) => path.includes("/availability")),
    ).toHaveLength(1);
  });

  it("giữ ngày đang chọn dù có ngày sớm hơn và chỉ chuyển sang ngày sớm nhất khi ngày đó hết lịch", async () => {
    fetchSlots = async () => ({
      slots: [
        ...paidSlots,
        { ...doctorA, startTime: "2026-10-29T03:00:00Z" },
        { ...doctorC, startTime: "2026-10-28T03:00:00Z" },
      ],
    });
    const { user } = await startBooking();
    await user.click(await screen.findByRole("radio", { name: "Bác sĩ Bình" }));
    await user.click(openDay(secondDay));
    await user.click(time("10:00"));

    await user.click(doctorOption("Bác sĩ Minh"));
    expect(openDay(secondDay)).toHaveAttribute("aria-pressed", "true");
    expect(openDay(firstDay)).toHaveAttribute("aria-pressed", "false");
    expect(time("09:00")).toHaveAttribute("aria-pressed", "false");

    await user.click(doctorOption("Bác sĩ Hà"));
    expect(dateOptions().getAllByRole("button")).toEqual([
      openDay(firstDay),
      openDay("Thứ năm 29/10"),
    ]);
    expect(openDay(firstDay)).toHaveAttribute("aria-pressed", "true");
    expect(time("08:00")).toHaveAttribute("aria-pressed", "false");
    expect(nextButton()).toBeDisabled();
  });

  it("đổi dịch vụ xóa bác sĩ, ngày và giờ thuộc dịch vụ cũ", async () => {
    const { user } = await startBooking();
    await user.click(await screen.findByRole("radio", { name: "Bác sĩ Hà" }));
    await user.click(openDay(firstDay));
    await user.click(time("08:00"));
    await user.click(screen.getByRole("radio", { name: /Khám gối/ }));
    expect(
      await screen.findByRole("radio", { name: "Bác sĩ Bình" }),
    ).not.toBeChecked();
    expect(screen.queryByRole("radio", { name: "Bác sĩ Hà" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Ngày khám" })).toBeNull();
    expect(screen.queryByRole("group", { name: "Giờ khám" })).toBeNull();
    expect(nextButton()).toBeDisabled();
  });

  it("báo lỗi tải giờ trống và cho phép thử lại", async () => {
    fetchSlots = vi
      .fn(fetchSlots)
      .mockRejectedValueOnce(new Error("unavailable"));
    const { user } = await startBooking();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Không tải được bác sĩ và lịch trống.",
    );
    expect(nextButton()).toBeDisabled();
    expect(screen.queryByRole("group", { name: "Ngày khám" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(
      await screen.findByRole("radio", { name: "Bác sĩ Hà" }),
    ).toBeInTheDocument();
  });

  it("dịch vụ không có lịch trống, hiện thông báo và khóa đi tiếp", async () => {
    fetchSlots = async () => ({ slots: [] });
    await startBooking();
    expect(await screen.findByText(noAvailability)).toHaveAttribute(
      "role",
      "status",
    );
    expect(
      screen.queryByRole("radiogroup", { name: "Bác sĩ khám" }),
    ).toBeNull();
    expect(screen.queryByRole("group", { name: "Ngày khám" })).toBeNull();
    expect(screen.queryByRole("group", { name: "Giờ khám" })).toBeNull();
    expect(nextButton()).toBeDisabled();
  });

  it("bỏ phản hồi đến muộn khi đổi dịch vụ, kể cả khi request cũ vẫn trả dữ liệu", async () => {
    const oldResponse = Promise.withResolvers<{
      slots: AvailabilitySlotDto[];
    }>();
    const newResponse = Promise.withResolvers<{
      slots: AvailabilitySlotDto[];
    }>();
    let oldSignal: AbortSignal | undefined;
    fetchSlots = (serviceId, signal) => {
      if (serviceId === freeService.id) return newResponse.promise;
      oldSignal = signal;
      return oldResponse.promise;
    };
    const { user } = await startBooking();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Đang tải bác sĩ và lịch trống",
    );
    await user.click(screen.getByRole("radio", { name: /Khám gối/ }));
    expect(oldSignal?.aborted).toBe(true);
    await act(async () => newResponse.resolve({ slots: freeSlots }));
    await user.click(doctorOption("Bác sĩ Bình"));
    await user.click(time("10:00"));
    await act(async () => oldResponse.resolve({ slots: paidSlots }));
    expect(doctorOption("Bác sĩ Bình")).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "Bác sĩ Hà" })).toBeNull();
    expect(time("10:00")).toHaveAttribute("aria-pressed", "true");
  });

  it("giữ bác sĩ nhưng khóa đặt lại khi backend báo giờ đã hết và bác sĩ không còn khung trống", async () => {
    book = vi.fn(() => {
      throw new ApiError(409, { errorCode: "SLOT_UNAVAILABLE" });
    });
    const { user, onBooked } = await startBooking();
    await user.click(await screen.findByRole("radio", { name: "Bác sĩ Hà" }));
    await user.click(openDay(firstDay));
    await user.click(time("08:00"));
    fetchSlots = async () => ({ slots: paidSlots.slice(1) });
    await reviewAndBook(user);
    expect(await screen.findByText(noAvailability)).toBeInTheDocument();
    expect(doctorOption("Bác sĩ Hà")).toBeChecked();
    expect(nextButton()).toBeDisabled();
    expect(onBooked).not.toHaveBeenCalled();
    await user.click(doctorOption("Bác sĩ Minh"));
    expect(openDay(firstDay)).toHaveAttribute("aria-pressed", "true");
    expect(time("13:30")).toBeEnabled();
  });

  it("quay lại từ xác nhận, chỉ gửi tổ hợp mới sau khi đổi bác sĩ, ngày và dịch vụ", async () => {
    const { user } = await startBooking();
    await user.click(await screen.findByRole("radio", { name: "Bác sĩ Hà" }));
    await user.click(openDay(firstDay));
    await user.click(time("08:00"));
    await reviewBooking(user);

    await user.click(screen.getByRole("button", { name: "Quay lại" }));
    await user.click(doctorOption("Bác sĩ Minh"));
    expect(nextButton()).toBeDisabled();
    await user.click(time("13:30"));
    await user.click(openDay(secondDay));
    expect(nextButton()).toBeDisabled();
    await user.click(time("09:00"));
    await user.click(screen.getByRole("radio", { name: /Khám gối/ }));
    await screen.findByRole("radio", { name: "Bác sĩ Bình" });
    expect(nextButton()).toBeDisabled();
    await user.click(nextButton());
    expect(screen.queryByRole("button", { name: "Đặt lịch khám" })).toBeNull();
    expect(book).not.toHaveBeenCalled();

    await user.click(doctorOption("Bác sĩ Bình"));
    await user.click(time("10:00"));
    await user.click(nextButton());
    await user.click(submitButton());
    expect(book).toHaveBeenCalledExactlyOnceWith({
      patientProfileId: patient.id,
      serviceId: freeService.id,
      doctorId: doctorC.doctorId,
      startTime: "2026-10-28T10:00:00+07:00",
      purpose: "Đau gối",
    });
  });

  it("không gửi giờ đã qua trong lúc màn xác nhận đang mở", async () => {
    const { user, onBooked } = await startBooking();
    await user.click(await screen.findByRole("radio", { name: "Bác sĩ Hà" }));
    await user.click(openDay(firstDay));
    await user.click(time("08:00"));
    await reviewBooking(user);

    vi.setSystemTime(new Date("2026-10-27T08:01:00+07:00"));
    await user.click(submitButton());
    expect(await screen.findByText(noAvailability)).toBeInTheDocument();
    expect(book).not.toHaveBeenCalled();
    expect(onBooked).not.toHaveBeenCalled();
    expect(nextButton()).toBeDisabled();
  });

  it("tải lại và yêu cầu chọn giờ mới nếu backend báo bác sĩ không còn đủ điều kiện", async () => {
    book = vi.fn(() => {
      throw new ApiError(409, { errorCode: "DOCTOR_NOT_ELIGIBLE" });
    });
    const { user, onBooked } = await startBooking();
    await user.click(await screen.findByRole("radio", { name: "Bác sĩ Hà" }));
    await user.click(openDay(firstDay));
    await user.click(time("08:00"));
    fetchSlots = async () => ({ slots: paidSlots.slice(1) });
    await reviewAndBook(user);

    const otherDoctor = await screen.findByRole("radio", {
      name: "Bác sĩ Minh",
    });
    expect(otherDoctor).not.toBeChecked();
    expect(screen.queryByRole("radio", { name: "Bác sĩ Hà" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Ngày khám" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Giờ khám" })).toBeNull();
    expect(nextButton()).toBeDisabled();
    expect(book).toHaveBeenCalledTimes(1);
    await user.click(otherDoctor);
    expect(time("13:30")).toHaveAttribute("aria-pressed", "false");
    expect(onBooked).not.toHaveBeenCalled();
  });

  it.each(["Trả sau", "Thanh toán ngay"] as const)(
    "gửi đúng bác sĩ bệnh nhân chọn dù có bác sĩ khác cùng giờ và chọn %s",
    async (paymentChoice) => {
      fetchSlots = async () => ({
        slots: [
          ...paidSlots,
          { ...doctorA, startTime: "2026-10-27T06:30:00Z" },
        ],
      });
      const { user, onBooked } = await startBooking(({ onFinish }) => (
        <button onClick={() => onFinish({ paid: true })}>
          Hoàn tất thanh toán
        </button>
      ));
      await user.click(
        await screen.findByRole("radio", { name: "Bác sĩ Minh" }),
      );
      await user.click(time("13:30"));
      await reviewAndBook(user);
      expect(
        await screen.findByRole("heading", {
          name: "Thanh toán phí khám",
          level: 2,
        }),
      ).toBeInTheDocument();
      expect(book).toHaveBeenCalledExactlyOnceWith({
        patientProfileId: patient.id,
        serviceId: paidService.id,
        doctorId: doctorB.doctorId,
        startTime: "2026-10-27T13:30:00+07:00",
        purpose: "Đau gối",
      });
      expect(onBooked).not.toHaveBeenCalled();
      await user.click(screen.getByRole("button", { name: paymentChoice }));
      if (paymentChoice === "Thanh toán ngay") {
        await user.click(screen.getByRole("checkbox"));
        await user.click(
          screen.getByRole("button", { name: "Đồng ý và thanh toán" }),
        );
        await user.click(
          screen.getByRole("button", { name: "Hoàn tất thanh toán" }),
        );
      }
      expect(onBooked).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          id: "apt-1",
          examFee: {
            amount: 250000,
            status: paymentChoice === "Trả sau" ? "PENDING_PAYMENT" : "PAID",
          },
        }),
      );
    },
  );

  it("gửi đúng bác sĩ đã chọn và xác nhận dịch vụ miễn phí", async () => {
    const { user, onBooked } = await startBooking();
    await user.click(screen.getByRole("radio", { name: /Khám gối/ }));
    await user.click(await screen.findByRole("radio", { name: "Bác sĩ Bình" }));
    await user.click(openDay(secondDay));
    await user.click(time("10:00"));
    await reviewAndBook(user);
    expect(book).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        serviceId: freeService.id,
        doctorId: doctorC.doctorId,
      }),
    );
    expect(onBooked).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        patient: expect.objectContaining({ id: patient.id }),
        examFee: { amount: 0, status: "NOT_REQUIRED" },
      }),
    );
  });
});
