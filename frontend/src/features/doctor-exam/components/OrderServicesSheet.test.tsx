import { beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { OrderServicesSheet } from "./OrderServicesSheet";
const request = vi.hoisted(() => vi.fn());
const success = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", () => ({ apiRequest: request }));
vi.mock("@/lib/messages/notify", () => ({
  notifySuccess: success,
  notifyError: vi.fn(),
}));
beforeEach(() => {
  request.mockReset();
  success.mockReset();
  localStorage.clear();
});
it("requires confirmation, sends consent and tells the patient to pay at Reception", async () => {
  request.mockResolvedValue({ roundNumber: 1, orders: [] });
  render(
    <OrderServicesSheet
      open
      onOpenChange={vi.fn()}
      visitId="v"
      laboratoryEnabled={false}
      existingOrders={[]}
      onSubmitted={vi.fn()}
      catalog={[
        {
          id: "xq",
          name: "X-quang",
          kind: "IMAGING",
          price: 150000,
          modality: "XR",
          description: "",
        },
      ]}
    />,
  );
  await userEvent.click(screen.getByRole("checkbox", { name: "X-quang" }));
  fireEvent.change(screen.getByLabelText("Lý do lâm sàng"), {
    target: { value: "Đau" },
  });
  fireEvent.change(screen.getByLabelText("Vùng cần chụp"), {
    target: { value: "Gối" },
  });
  expect(screen.getByRole("button", { name: "Gửi chỉ định" })).toBeDisabled();
  await userEvent.click(screen.getByRole("checkbox", { name: /Tôi xác nhận/ }));
  fireEvent.click(screen.getByRole("button", { name: "Gửi chỉ định" }));
  await waitFor(() => expect(request).toHaveBeenCalled());
  expect(
    JSON.parse(request.mock.calls[0][1].body).patientConsentConfirmed,
  ).toBe(true);
  await waitFor(() =>
    expect(success).toHaveBeenCalledWith(
      "Đã gửi chỉ định cho lễ tân. Bệnh nhân vui lòng đến quầy để thanh toán.",
    ),
  );
});

it("keeps imaging and lab selections across tabs and sends one ordering round", async () => {
  request.mockResolvedValue({ roundNumber: 1, orders: [] });
  const user = userEvent.setup();
  render(
    <OrderServicesSheet
      open
      onOpenChange={vi.fn()}
      visitId="v"
      laboratoryEnabled
      existingOrders={[]}
      onSubmitted={vi.fn()}
      catalog={[
        {
          id: "mri",
          name: "MRI",
          kind: "IMAGING",
          price: 1500000,
          modality: "MRI",
          description: "",
        },
        {
          id: "lab",
          name: "CRP",
          kind: "LABORATORY",
          price: 120000,
          modality: null,
          description: "",
        },
      ]}
    />,
  );
  await user.click(screen.getByRole("checkbox", { name: "MRI" }));
  fireEvent.change(screen.getByLabelText("Vùng cần chụp"), {
    target: { value: "Gối" },
  });
  await user.click(screen.getByRole("tab", { name: "Xét nghiệm" }));
  await user.click(screen.getByRole("checkbox", { name: "CRP" }));
  for (const field of screen.getAllByLabelText("Lý do lâm sàng")) {
    fireEvent.change(field, { target: { value: "Đau gối" } });
  }
  await user.click(screen.getByRole("checkbox", { name: /Tôi xác nhận/ }));
  await user.click(screen.getByRole("button", { name: "Gửi chỉ định" }));
  await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
  const [path, init] = request.mock.calls[0];
  expect(path).toBe("/api/v1/visits/v/clinical-ordering-rounds");
  expect(
    JSON.parse(init.body).orders.map(
      (item: { serviceId: string }) => item.serviceId,
    ),
  ).toEqual(["mri", "lab"]);
});
