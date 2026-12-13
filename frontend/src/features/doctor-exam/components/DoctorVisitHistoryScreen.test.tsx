import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { listDoctorVisitHistory } from "@/lib/api/examQueueApi";
import { DoctorVisitHistoryScreen } from "./DoctorVisitHistoryScreen";

const nav = vi.hoisted(() => ({
  search: "",
  listeners: new Set<() => void>(),
}));

vi.mock("next/navigation", async () => {
  const React = await import("react");
  const navigate = (next: string) => {
    nav.search = next.split("?")[1] ?? "";
    nav.listeners.forEach((listener) => listener());
  };
  return {
    usePathname: () => "/doctor/visit-history",
    useRouter: () => ({ push: navigate, replace: navigate }),
    useSearchParams: () => {
      const search = React.useSyncExternalStore(
        (listener) => {
          nav.listeners.add(listener);
          return () => nav.listeners.delete(listener);
        },
        () => nav.search,
        () => nav.search,
      );
      return new URLSearchParams(search);
    },
  };
});

vi.mock("@/lib/api/examQueueApi", () => ({ listDoctorVisitHistory: vi.fn() }));

beforeEach(() => {
  nav.search = "";
});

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
  expect(nav.search).toBe("patientId=patient-04");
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
  expect(nav.search).toBe("");
});

it("restores search, page, and patientId from URL searchParams", async () => {
  const patient = {
    patientProfileId: "patient-04",
    patientName: "Nguyễn Vũ Trần Tín",
    patientCode: "BN-000004",
    finishedAt: null,
  };
  const recent = { ...patient, visitId: "recent" };
  vi.mocked(listDoctorVisitHistory).mockResolvedValue({
    items: [recent] as Awaited<
      ReturnType<typeof listDoctorVisitHistory>
    >["items"],
    hasMore: false,
  });

  nav.search = "search=T%C3%ADn&page=2";
  render(<DoctorVisitHistoryScreen />);
  expect(await screen.findByDisplayValue("Tín")).toBeInTheDocument();
  expect(listDoctorVisitHistory).toHaveBeenCalledWith(
    "Tín",
    2,
    expect.any(AbortSignal),
    undefined,
  );
});
