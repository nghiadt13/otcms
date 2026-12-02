import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { listDoctorVisitHistory } from "@/lib/api/examQueueApi";
import { DoctorVisitHistoryScreen } from "./DoctorVisitHistoryScreen";

vi.mock("@/lib/api/examQueueApi", () => ({ listDoctorVisitHistory: vi.fn() }));

it("opens one patient profile with separate links for both completed visits", async () => {
  const user = userEvent.setup();
  const patient = {
    patientProfileId: "patient-04",
    patientName: "Nguyễn Vũ Trần Tín",
    patientCode: "BN-000004",
    finishedAt: null,
  };
  const recent = { ...patient, visitId: "recent" };
  const old = { ...patient, visitId: "old" };
  vi.mocked(listDoctorVisitHistory).mockImplementation(
    async (_search, _page, _signal, patientId) => ({
      items: (patientId ? [recent, old] : [recent]) as Awaited<
        ReturnType<typeof listDoctorVisitHistory>
      >["items"],
      hasMore: false,
    }),
  );

  render(<DoctorVisitHistoryScreen />);
  await user.click(await screen.findByRole("button", { name: "Xem hồ sơ" }));
  expect(
    await screen.findByRole("heading", { name: /BN-000004/ }),
  ).toBeInTheDocument();
  const links = await screen.findAllByRole("link", { name: "Xem kết quả" });
  expect(links.map((link) => link.getAttribute("href"))).toEqual([
    "/doctor/visits/recent/examination#closing",
    "/doctor/visits/old/examination#closing",
  ]);
  expect(listDoctorVisitHistory).toHaveBeenLastCalledWith(
    "",
    0,
    expect.any(AbortSignal),
    "patient-04",
  );

  await user.click(screen.getByRole("button", { name: "Về danh sách hồ sơ" }));
  expect(
    await screen.findByRole("button", { name: "Xem hồ sơ" }),
  ).toBeInTheDocument();
});
