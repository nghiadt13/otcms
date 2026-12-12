import { expect, test, type Page } from "@playwright/test";

const TODAY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Ho_Chi_Minh",
}).format(new Date());

const START_TIME_A = `${TODAY}T08:00:00+07:00`;
const START_TIME_B = `${TODAY}T08:30:00+07:00`;

type RoomQueueEntry = {
  id: string;
  visitId: string;
  queueNumber: number | null;
  stage: "EXAM" | "SERVICE" | "RESULT_REVIEW";
  status: string;
  sortOrder: number;
};

async function setupQueueFlowApi(page: Page) {
  const appointments = [
    {
      id: "apt-paid-a",
      appointmentCode: "AP-PAID01",
      patientProfileId: "pat-a",
      patientCode: "BN-000101",
      patientName: "Nguyễn Văn A",
      serviceId: "svc-exam",
      serviceName: "Khám chuyên khoa Chấn thương Chỉnh hình",
      servicePrice: 200_000,
      doctorId: "doc-1",
      doctorDisplayName: "BS. Nguyễn Văn Xuân",
      status: "CONFIRMED",
      startTime: START_TIME_A,
      examFeePaid: true,
      hasActiveArrival: true,
    },
    {
      id: "apt-unpaid-b",
      appointmentCode: "AP-UNPAID02",
      patientProfileId: "pat-b",
      patientCode: "BN-000102",
      patientName: "Trần Thị B",
      serviceId: "svc-exam",
      serviceName: "Khám chuyên khoa Chấn thương Chỉnh hình",
      servicePrice: 200_000,
      doctorId: "doc-1",
      doctorDisplayName: "BS. Nguyễn Văn Xuân",
      status: "CONFIRMED",
      startTime: START_TIME_B,
      examFeePaid: false,
      hasActiveArrival: false,
    },
  ];

  const clinicalRounds = [
    {
      roundId: "round-c-1",
      visitId: "visit-c",
      patientProfileId: "pat-c",
      patientName: "Lê Văn C",
      roundNumber: 1,
      orderedAt: `${TODAY}T08:15:00+07:00`,
      orders: [
        {
          serviceOrderId: "ord-lab-1",
          serviceId: "svc-lab",
          serviceName: "Xét nghiệm Công thức máu",
          serviceType: "LABORATORY",
          price: 150_000,
          orderStatus: "ORDERED",
          paymentStatus: "UNPAID",
          diagnostic: null,
          laboratoryAssignment: null,
        },
        {
          serviceOrderId: "ord-img-1",
          serviceId: "svc-xray",
          serviceName: "Chụp X-quang khớp gối",
          serviceType: "IMAGING",
          price: 250_000,
          orderStatus: "ORDERED",
          paymentStatus: "UNPAID",
          diagnostic: null,
          laboratoryAssignment: null,
        },
      ],
    },
  ];

  const examQueueItems = [
    {
      visitId: "visit-rev-1",
      queueNumber: 1,
      examStatus: "WAITING",
      source: "SCHEDULED",
      appointmentId: "apt-rev-1",
      patientProfileId: "pat-rev-1",
      patientName: "Phạm Minh Đọc KQ 1",
      doctorProfileId: "doc-1",
      doctorName: "BS. Nguyễn Văn Xuân",
      roomId: "room-pk01",
      roomLabel: "PK-01 · Phòng khám 1",
      serviceId: "svc-exam",
      queuedAt: `${TODAY}T07:50:00+07:00`,
      startedAt: null,
      finishedAt: null,
    },
    {
      visitId: "visit-rev-2",
      queueNumber: 3,
      examStatus: "WAITING",
      source: "SCHEDULED",
      appointmentId: "apt-rev-2",
      patientProfileId: "pat-rev-2",
      patientName: "Hoàng Thị Đọc KQ 2",
      doctorProfileId: "doc-1",
      doctorName: "BS. Nguyễn Văn Xuân",
      roomId: "room-pk01",
      roomLabel: "PK-01 · Phòng khám 1",
      serviceId: "svc-exam",
      queuedAt: `${TODAY}T07:55:00+07:00`,
      startedAt: null,
      finishedAt: null,
    },
  ];

  const examEntries: RoomQueueEntry[] = [];
  const reviewEntries: RoomQueueEntry[] = [
    {
      id: "qe-rev-1",
      visitId: "visit-rev-1",
      queueNumber: 1,
      stage: "RESULT_REVIEW",
      status: "WAITING",
      sortOrder: 1000,
    },
    {
      id: "qe-rev-2",
      visitId: "visit-rev-2",
      queueNumber: 3,
      stage: "RESULT_REVIEW",
      status: "WAITING",
      sortOrder: 2000,
    },
  ];

  let lastCalledStage: "EXAM" | "RESULT_REVIEW" | null = null;
  let nextQueueNumber = 4;

  const activeClaims = new Map<
    string,
    {
      appointmentId: string;
      claimedByAccountId: string;
      holderLabel: string;
      expiresAt: string;
    }
  >();

  await page.addInitScript(() => {
    localStorage.setItem("otcms.auth.hasSession", "1");
    localStorage.removeItem("otcms:reception-counter-mode");
  });

  await page.route(/\/api\//, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const headers = {
      "access-control-allow-origin":
        request.headers().origin || "http://localhost:3000",
      "access-control-allow-credentials": "true",
      "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
      "access-control-allow-headers":
        "authorization,content-type,x-csrf-token,idempotency-key",
    };
    const respond = (json: unknown, status = 200) =>
      route.fulfill({ status, headers, json });

    if (request.method() === "OPTIONS") {
      return route.fulfill({ status: 204, headers });
    }
    if (url.pathname === "/api/auth/csrf") {
      return respond({ csrfToken: "e2e-csrf" });
    }
    if (url.pathname === "/api/auth/refresh") {
      return respond({
        accessToken: "e2e-token",
        expiresIn: 3600,
        accountId: "rec-1",
        accountType: "RECEPTIONIST",
      });
    }
    if (url.pathname === "/api/v1/me") {
      return respond({
        id: "rec-1",
        kind: "STAFF",
        displayName: "Lễ tân Minh",
        role: "RECEPTIONIST",
        accountType: "RECEPTIONIST",
        status: "ACTIVE",
        username: "reception1",
        mustChangePassword: false,
      });
    }
    if (url.pathname.includes("/notifications")) {
      return respond({ items: [], unreadCount: 0, total: 0 });
    }
    if (url.pathname === "/api/v1/appointments" && request.method() === "GET") {
      const patientProfileId = url.searchParams.get("patientProfileId");
      const items = patientProfileId
        ? appointments.filter((a) => a.patientProfileId === patientProfileId)
        : appointments;
      return respond({
        page: 0,
        size: 100,
        hasMore: false,
        items,
      });
    }
    if (
      url.pathname.match(/^\/api\/v1\/appointments\/[^/]+$/) &&
      request.method() === "GET"
    ) {
      const id = url.pathname.split("/").pop();
      const found = appointments.find((a) => a.id === id);
      return found ? respond(found) : respond({ error: "Not found" }, 404);
    }
    if (url.pathname === "/api/v1/reception/arrivals") {
      return respond({
        date: TODAY,
        page: 0,
        size: 100,
        hasMore: false,
        items: [
          {
            arrivalId: "arr-a",
            patientProfileId: "pat-a",
            patientName: "Nguyễn Văn A",
            arrivedAt: `${TODAY}T07:55:00+07:00`,
            status: "ACTIVE",
            manual: false,
          },
        ],
      });
    }
    if (
      url.pathname === "/api/v1/reception/counter-claims" &&
      request.method() === "GET"
    ) {
      return respond({
        currentAccountId: "rec-1",
        assignedCounterLabel: "Quầy lễ tân 01",
        claims: Array.from(activeClaims.values()),
      });
    }
    if (
      url.pathname === "/api/v1/reception/counter-claims/claim-next" &&
      request.method() === "POST"
    ) {
      const body = request.postDataJSON() as {
        candidateAppointmentIds: string[];
      };
      for (const id of body.candidateAppointmentIds ?? []) {
        const held = activeClaims.get(id);
        if (!held || held.claimedByAccountId === "rec-1") {
          const claim = {
            appointmentId: id,
            claimedByAccountId: "rec-1",
            holderLabel: "Quầy lễ tân 01",
            expiresAt: new Date(Date.now() + 300_000).toISOString(),
          };
          activeClaims.set(id, claim);
          return respond(claim);
        }
      }
      return route.fulfill({ status: 204, headers });
    }
    if (
      url.pathname.match(/^\/api\/v1\/reception\/counter-claims\/[^/]+$/) &&
      request.method() === "POST"
    ) {
      const id = url.pathname.split("/").pop()!;
      const held = activeClaims.get(id);
      if (held && held.claimedByAccountId !== "rec-1") {
        return respond(
          {
            claimed: false,
            claim: held,
            conflictMessage: `Hồ sơ đang được xử lý tại ${held.holderLabel}.`,
          },
          409,
        );
      }
      const claim = {
        appointmentId: id,
        claimedByAccountId: "rec-1",
        holderLabel: "Quầy lễ tân 01",
        expiresAt: new Date(Date.now() + 300_000).toISOString(),
      };
      activeClaims.set(id, claim);
      return respond({ claimed: true, claim, conflictMessage: null });
    }
    if (
      url.pathname.match(/^\/api\/v1\/reception\/counter-claims\/[^/]+$/) &&
      request.method() === "DELETE"
    ) {
      const id = url.pathname.split("/").pop()!;
      activeClaims.delete(id);
      return route.fulfill({ status: 204, headers });
    }
    if (url.pathname === "/api/v1/reception/clinical-ordering-rounds") {
      return respond({ items: clinicalRounds, hasMore: false });
    }
    if (url.pathname.endsWith("/reception-verification")) {
      const patientId = url.pathname.split("/")[4];
      const apt = appointments.find((a) => a.patientProfileId === patientId);
      return respond({
        patientProfileId: patientId,
        fullName: apt?.patientName ?? "Bệnh nhân",
        dateOfBirth: "1995-05-11",
      });
    }
    if (url.pathname.endsWith("/return-candidate")) {
      return route.fulfill({ status: 204, headers });
    }
    if (
      url.pathname.match(/^\/api\/v1\/appointments\/[^/]+\/check-in$/) &&
      request.method() === "POST"
    ) {
      const id = url.pathname.split("/")[4];
      const apt = appointments.find((a) => a.id === id);
      if (apt) {
        apt.status = "CHECKED_IN";
        const visitId = `visit-${apt.patientProfileId}`;
        const queueNumber = nextQueueNumber++;
        examQueueItems.push({
          visitId,
          queueNumber,
          examStatus: "WAITING",
          source: "SCHEDULED",
          appointmentId: apt.id,
          patientProfileId: apt.patientProfileId,
          patientName: apt.patientName,
          doctorProfileId: "doc-1",
          doctorName: apt.doctorDisplayName,
          roomId: "room-pk01",
          roomLabel: "PK-01 · Phòng khám 1",
          serviceId: apt.serviceId,
          queuedAt: `${TODAY}T08:05:00+07:00`,
          startedAt: null,
          finishedAt: null,
        });
        examEntries.push({
          id: `qe-exam-${apt.patientProfileId}`,
          visitId,
          queueNumber,
          stage: "EXAM",
          status: "WAITING",
          sortOrder: queueNumber * 1000,
        });
        return respond({
          visitId,
          queueNumber,
          roomLabel: "PK-01 · Phòng khám 1",
          doctorName: apt.doctorDisplayName,
        });
      }
      return respond({ error: "Not found" }, 404);
    }
    if (url.pathname === "/api/v1/exam-queue") {
      return respond({ items: examQueueItems });
    }
    if (url.pathname === "/api/v1/queue/rooms/room-pk01") {
      const stage = url.searchParams.get("stage");
      if (stage === "RESULT_REVIEW") return respond(reviewEntries);
      if (stage === "EXAM") return respond(examEntries);
      // Unified 1:1 ordering matching UnifiedDoctorQueueOrdering
      const all = [...reviewEntries, ...examEntries];
      const serving = all.filter(
        (e) => e.status === "CALLED" || e.status === "IN_EXAMINATION",
      );
      const revWaiting = reviewEntries.filter((e) => e.status === "WAITING");
      const examWaiting = examEntries.filter((e) => e.status === "WAITING");
      const waiting: RoomQueueEntry[] = [];
      let ri = 0;
      let ei = 0;
      let pickExam = lastCalledStage === "RESULT_REVIEW";
      while (ri < revWaiting.length || ei < examWaiting.length) {
        if (pickExam) {
          if (ei < examWaiting.length) waiting.push(examWaiting[ei++]);
          else if (ri < revWaiting.length) waiting.push(revWaiting[ri++]);
        } else {
          if (ri < revWaiting.length) waiting.push(revWaiting[ri++]);
          else if (ei < examWaiting.length) waiting.push(examWaiting[ei++]);
        }
        pickExam = !pickExam;
      }
      const absent = all.filter((e) => e.status === "ABSENT");
      return respond([...serving, ...waiting, ...absent]);
    }
    if (
      url.pathname === "/api/v1/queue/rooms/room-pk01/call-next" &&
      request.method() === "POST"
    ) {
      // Mirrors QueueStateMachineImpl 1:1 interleaving between RESULT_REVIEW and EXAM
      const order: ("RESULT_REVIEW" | "EXAM")[] =
        lastCalledStage === "RESULT_REVIEW"
          ? ["EXAM", "RESULT_REVIEW"]
          : ["RESULT_REVIEW", "EXAM"];

      let picked: RoomQueueEntry | undefined;
      for (const stage of order) {
        const list = stage === "RESULT_REVIEW" ? reviewEntries : examEntries;
        picked = list.find((entry) => entry.status === "WAITING");
        if (picked) {
          picked.status = "CALLED";
          lastCalledStage = stage;
          break;
        }
      }
      if (!picked) {
        return respond({ messageCode: "MSG-44" }, 409);
      }
      return respond({ messageCode: "MSG-43", entry: picked });
    }
    if (
      url.pathname.match(/^\/api\/v1\/queue\/entries\/[^/]+\/absence$/) &&
      request.method() === "POST"
    ) {
      const entryId = url.pathname.split("/")[5];
      const all = [...reviewEntries, ...examEntries];
      const target = all.find((e) => e.id === entryId);
      if (target) {
        target.status = "ABSENT";
        return respond({ messageCode: "MSG-43", entry: target });
      }
      return respond({ error: "Not found" }, 404);
    }

    return respond({ items: [] });
  });
}

test("luồng hàng đợi end-to-end: 4 quầy lễ tân A/B/C → check-in → phòng khám xen kẽ 1:1 Đọc KQ và Khám", async ({
  page,
}) => {
  await setupQueueFlowApi(page);

  // 1. Mở màn Tiếp nhận bệnh nhân & kiểm tra thanh điều phối 4 quầy + 3 làn A/B/C
  await page.goto("reception");
  await expect(
    page.getByRole("heading", { name: "Tiếp nhận bệnh nhân" }),
  ).toBeVisible();

  const counterBar = page.getByRole("region", {
    name: "Điều phối quầy lễ tân",
  });
  await expect(counterBar).toBeVisible();
  await expect(counterBar.getByText("Quầy lễ tân 01")).toBeVisible();
  await expect(
    counterBar.getByRole("button", { name: /Hàng A · Đã thanh toán/ }),
  ).toContainText("1");
  await expect(
    counterBar.getByRole("button", { name: /Hàng B · Chưa thanh toán/ }),
  ).toContainText("1");
  await expect(
    counterBar.getByRole("button", { name: /Hàng C · Thu phí chỉ định/ }),
  ).toContainText("1");

  // 2. Lọc Hàng A (Đã thanh toán) -> chỉ thấy Nguyễn Văn A
  await counterBar
    .getByRole("button", { name: /Hàng A · Đã thanh toán/ })
    .click();
  await expect(page.getByText("Nguyễn Văn A")).toBeVisible();
  await expect(page.getByText("Trần Thị B")).toBeHidden();

  // 3. Bấm "Gọi lượt tiếp theo" ở Quầy 1 -> mở màn check-in inline cho Nguyễn Văn A -> Xác minh & Check-in vào PK-01
  await counterBar.getByRole("button", { name: "Gọi lượt tiếp theo" }).click();
  await expect(
    page.getByRole("button", { name: "Xác minh hồ sơ bệnh nhân" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Xác minh hồ sơ bệnh nhân" }).click();
  await expect(page.getByText(/Đã xác minh hồ sơ: Nguyễn Văn A/)).toBeVisible();
  await page.getByRole("button", { name: "Check-in lịch hẹn" }).click();
  await expect(
    page.getByText(/Đã tiếp nhận bệnh nhân.*Số thứ tự 4/).first(),
  ).toBeVisible();

  // Quay lại danh sách tiếp nhận
  await page
    .getByRole("button", { name: "Quay lại danh sách" })
    .first()
    .click();

  // 4. Chuyển sang chế độ Thu phí chỉ định -> bấm "Gọi lượt tiếp theo" -> chuyển sang /reception/orders (Hàng C)
  await counterBar.getByLabel("Chế độ quầy").selectOption("BILLING");
  await counterBar.getByRole("button", { name: "Gọi lượt tiếp theo" }).click();
  await expect(page).toHaveURL(/\/reception\/orders$/);
  await expect(page.getByRole("heading", { name: "Lê Văn C" })).toBeVisible();

  // 5. Sang màn Hàng đợi phòng (/reception/queues) -> kiểm tra xen kẽ 1:1 giữa Đọc KQ (RESULT_REVIEW) và Khám mới (EXAM)
  await page.goto("reception/queues");
  await expect(
    page.getByText(/PK-01 · Phòng khám 1 · đang phục vụ/),
  ).toBeVisible();
  await expect(page.getByText("Phạm Minh Đọc KQ 1")).toBeVisible();
  await expect(page.getByText("Nguyễn Văn A")).toBeVisible();

  // Lần gọi 1: Ưu tiên Đọc KQ (Số 1 – Đọc KQ)
  await page.getByRole("button", { name: "Gọi tiếp" }).click();
  await expect(page.getByText("Đang gọi: Số 1 – Đọc KQ")).toBeVisible();

  // Giả lập lượt 1 kết thúc/vắng để phòng trống -> gọi tiếp lần 2
  await page.getByRole("button", { name: "Vắng" }).click();
  await expect(page.getByRole("button", { name: "Gọi tiếp" })).toBeEnabled();

  // Lần gọi 2: Xen kẽ 1:1 -> phải gọi Khám mới (Số 4 – Khám: Nguyễn Văn A), KHÔNG bỏ đói hàng khám mới dù vẫn còn Hoàng Thị Đọc KQ 2
  await page.getByRole("button", { name: "Gọi tiếp" }).click();
  await expect(page.getByText("Đang gọi: Số 4 – Khám")).toBeVisible();
});

test("màn Bác sĩ 1 nút gọi xen kẽ 1:1 (Đọc kết quả ↔ Khám mới) & màn Bệnh nhân xem tiến độ đọc kết quả", async ({
  page,
}) => {
  let activeRole: "DOCTOR" | "PATIENT" = "DOCTOR";
  let lastCalledStage: "EXAM" | "RESULT_REVIEW" | null = null;
  let doctorQueue: RoomQueueEntry[] = [
    {
      id: "qe-rev-1",
      visitId: "visit-rev-1",
      queueNumber: 1,
      stage: "RESULT_REVIEW",
      status: "WAITING",
      sortOrder: 1000,
    },
    {
      id: "qe-exam-1",
      visitId: "visit-exam-1",
      queueNumber: 4,
      stage: "EXAM",
      status: "WAITING",
      sortOrder: 1000,
    },
    {
      id: "qe-rev-2",
      visitId: "visit-rev-2",
      queueNumber: 3,
      stage: "RESULT_REVIEW",
      status: "WAITING",
      sortOrder: 2000,
    },
  ];

  const doctorPatients = [
    {
      visitId: "visit-rev-1",
      queueNumber: 1,
      examStatus: "AWAITING_CONCLUSION",
      source: "SCHEDULED",
      appointmentId: "apt-rev-1",
      patientProfileId: "pat-rev-1",
      patientCode: "BN-000101",
      patientName: "Phạm Minh Đọc KQ 1",
      dateOfBirth: "1995-05-10",
      gender: "MALE",
      doctorProfileId: "doc-1",
      doctorName: "BS. Nguyễn Văn Xuân",
      roomId: "room-pk01",
      roomLabel: "PK-01 · Phòng khám 1",
      serviceId: "svc-exam",
      queuedAt: `${TODAY}T07:50:00+07:00`,
      startedAt: `${TODAY}T08:00:00+07:00`,
      finishedAt: null,
      serviceOrders: [
        {
          id: "ord-1",
          serviceName: "Xét nghiệm công thức máu (CBC)",
          status: "RESULTS_AVAILABLE",
          paymentStatus: "PAID",
        },
      ],
    },
    {
      visitId: "visit-exam-1",
      queueNumber: 4,
      examStatus: "WAITING",
      source: "SCHEDULED",
      appointmentId: "apt-exam-1",
      patientProfileId: "pat-exam-1",
      patientCode: "BN-000104",
      patientName: "Nguyễn Văn A",
      dateOfBirth: "1998-03-12",
      gender: "MALE",
      doctorProfileId: "doc-1",
      doctorName: "BS. Nguyễn Văn Xuân",
      roomId: "room-pk01",
      roomLabel: "PK-01 · Phòng khám 1",
      serviceId: "svc-exam",
      queuedAt: `${TODAY}T08:05:00+07:00`,
      startedAt: null,
      finishedAt: null,
      serviceOrders: [],
    },
    {
      visitId: "visit-rev-2",
      queueNumber: 3,
      examStatus: "AWAITING_CONCLUSION",
      source: "SCHEDULED",
      appointmentId: "apt-rev-2",
      patientProfileId: "pat-rev-2",
      patientCode: "BN-000103",
      patientName: "Hoàng Thị Đọc KQ 2",
      dateOfBirth: "1990-08-20",
      gender: "FEMALE",
      doctorProfileId: "doc-1",
      doctorName: "BS. Nguyễn Văn Xuân",
      roomId: "room-pk01",
      roomLabel: "PK-01 · Phòng khám 1",
      serviceId: "svc-exam",
      queuedAt: `${TODAY}T07:55:00+07:00`,
      startedAt: `${TODAY}T08:10:00+07:00`,
      finishedAt: null,
      serviceOrders: [
        {
          id: "ord-2",
          serviceName: "Chụp X-quang khớp gối",
          status: "RESULTS_AVAILABLE",
          paymentStatus: "PAID",
        },
      ],
    },
  ];

  function buildUnified(): RoomQueueEntry[] {
    const serving = doctorQueue.filter(
      (e) => e.status === "CALLED" || e.status === "IN_EXAMINATION",
    );
    const revW = doctorQueue.filter(
      (e) => e.stage === "RESULT_REVIEW" && e.status === "WAITING",
    );
    const examW = doctorQueue.filter(
      (e) => e.stage === "EXAM" && e.status === "WAITING",
    );
    const waiting: RoomQueueEntry[] = [];
    let ri = 0;
    let ei = 0;
    let pickExam = lastCalledStage === "RESULT_REVIEW";
    while (ri < revW.length || ei < examW.length) {
      if (pickExam) {
        if (ei < examW.length) waiting.push(examW[ei++]);
        else if (ri < revW.length) waiting.push(revW[ri++]);
      } else {
        if (ri < revW.length) waiting.push(revW[ri++]);
        else if (ei < examW.length) waiting.push(examW[ei++]);
      }
      pickExam = !pickExam;
    }
    return [...serving, ...waiting];
  }

  await page.addInitScript(() => {
    localStorage.setItem("otcms.auth.hasSession", "1");
  });

  await page.route(/\/api\//, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const headers = {
      "access-control-allow-origin":
        request.headers().origin || "http://localhost:3000",
      "access-control-allow-credentials": "true",
      "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
      "access-control-allow-headers":
        "authorization,content-type,x-csrf-token,idempotency-key",
    };
    const respond = (json: unknown, status = 200) =>
      route.fulfill({ status, headers, json });

    if (request.method() === "OPTIONS") {
      return route.fulfill({ status: 204, headers });
    }
    if (url.pathname === "/api/auth/csrf") {
      return respond({ csrfToken: "e2e-csrf" });
    }
    if (url.pathname === "/api/auth/refresh") {
      return respond(
        activeRole === "DOCTOR"
          ? {
              accessToken: "e2e-doctor-token",
              expiresIn: 3600,
              accountId: "doc-acc-1",
              accountType: "DOCTOR",
            }
          : {
              accessToken: "e2e-patient-token",
              expiresIn: 3600,
              accountId: "pat-acc-2",
              accountType: "PATIENT",
            },
      );
    }
    if (url.pathname === "/api/v1/me") {
      return respond(
        activeRole === "DOCTOR"
          ? {
              id: "doc-acc-1",
              kind: "STAFF",
              username: "bs.xuan",
              displayName: "BS. Nguyễn Văn Xuân",
              role: "DOCTOR",
              accountType: "DOCTOR",
              status: "ACTIVE",
              mustChangePassword: false,
            }
          : {
              id: "pat-acc-2",
              kind: "PATIENT",
              username: "hoang.thi.2",
              displayName: "Hoàng Thị Đọc KQ 2",
              role: "PATIENT",
              accountType: "PATIENT",
              status: "ACTIVE",
              mustChangePassword: false,
            },
      );
    }
    if (url.pathname.includes("/notifications")) {
      return respond({ items: [], unreadCount: 0 });
    }
    if (url.pathname === "/api/v1/doctors/me/shifts") {
      return respond({ items: [{ id: "shift-1", roomId: "room-pk01" }] });
    }
    if (url.pathname === "/api/v1/doctor/exam-queue") {
      return respond({ items: doctorPatients });
    }
    if (url.pathname === "/api/v1/appointments") {
      return respond({
        items: [],
        page: 0,
        size: 100,
        totalItems: 0,
        totalPages: 0,
      });
    }
    if (url.pathname === "/api/v1/queue/rooms/room-pk01") {
      return respond(buildUnified());
    }
    if (
      url.pathname === "/api/v1/queue/rooms/room-pk01/call-next" &&
      request.method() === "POST"
    ) {
      const next = buildUnified().find((e) => e.status === "WAITING");
      if (!next) return respond({ messageCode: "MSG-41" }, 404);
      next.status = "CALLED";
      lastCalledStage = next.stage as "EXAM" | "RESULT_REVIEW";
      return respond({ message: "MSG-43", entry: next });
    }
    if (url.pathname === "/api/v1/me/visits") {
      return respond([
        {
          id: "visit-rev-2",
          visitDate: TODAY,
          status: "AWAITING_CONCLUSION",
          patient: {
            id: "pat-rev-2",
            fullName: "Hoàng Thị Đọc KQ 2",
            relationship: "SELF",
          },
        },
      ]);
    }
    if (url.pathname === "/api/v1/visits/visit-rev-2/progress") {
      return respond({
        visitId: "visit-rev-2",
        source: "SCHEDULED",
        status: "OPEN",
        currentStage: "AWAITING_CONCLUSION",
        arrivedAt: `${TODAY}T07:55:00+07:00`,
        queuePosition: null,
        currentRoom: "PK-01",
        queueNumber: 3,
        queueStage: "RESULT_REVIEW",
        peopleAhead: 1,
        beingCalled: false,
        examQueue: null,
        resultReviewQueue: {
          queueNumber: 3,
          status: "WAITING",
          roomCode: "PK-01",
          peopleAhead: 1,
          beingCalled: false,
        },
        serviceOrders: [
          {
            orderId: "ord-2",
            orderCode: "SO-ee4bca1455204fb09bd20446f1e06",
            serviceName: "Chụp X-quang khớp gối",
            status: "RESULTS_AVAILABLE",
            paymentStatus: "PAID",
            roomId: "room-xray",
            roomName: "XQ-01",
            queue: null,
          },
        ],
      });
    }
    return respond({ items: [] });
  });

  // 1. Màn Bác sĩ (/doctor/today): chỉ có 1 nút duy nhất & 1 danh sách chờ gộp 1:1
  await page.goto("doctor/today");
  await expect(
    page.getByRole("heading", { name: "Bệnh nhân hôm nay" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Gọi bệnh nhân tiếp theo (3)" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /Gọi khám mới/ })).toBeHidden();
  await expect(
    page.getByRole("button", { name: /Gọi đọc kết quả/ }),
  ).toBeHidden();
  await expect(page.getByText(/Hàng chờ khám & đọc kết quả/)).toBeVisible();

  // Lần gọi 1 -> Gọi Đọc kết quả (Số 1 - Phạm Minh Đọc KQ 1)
  await page
    .getByRole("button", { name: "Gọi bệnh nhân tiếp theo (3)" })
    .click();
  await expect(page.getByText("Đang gọi: Số 1 – Đọc kết quả")).toBeVisible();

  // Giả lập ca 1 đã xong (phòng trống) -> làm mới -> lần gọi 2 phải xen kẽ 1:1 gọi Khám mới (Số 4 - Nguyễn Văn A)
  doctorQueue = doctorQueue.map((e) =>
    e.id === "qe-rev-1" ? { ...e, status: "COMPLETED" } : e,
  );
  await page.getByRole("button", { name: "Làm mới" }).click();
  await expect(
    page.getByRole("button", { name: "Gọi bệnh nhân tiếp theo (2)" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Gọi bệnh nhân tiếp theo (2)" })
    .click();
  await expect(page.getByText("Đang gọi: Số 4 – Khám")).toBeVisible();

  // 2. Màn Bệnh nhân (/portal/visits/visit-rev-2): bước Bác sĩ kết luận hiện số cũ (Số 3) & số người trước theo hàng gộp 1:1
  activeRole = "PATIENT";
  await page.goto("portal/visits/visit-rev-2");
  await expect(
    page.getByRole("heading", { name: "Tiến độ lượt khám" }),
  ).toBeVisible();
  await expect(page.getByText("Đang chờ bác sĩ đọc kết quả")).toBeVisible();
  await expect(page.getByText("Bác sĩ kết luận")).toBeVisible();
  await expect(page.getByText(/Còn 1 người trước bạn/).first()).toBeVisible();
  await expect(page.getByText("XQ-01 · Mã SO-EE4BCA14")).toBeVisible();
});
