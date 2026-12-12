import { describe, expect, it } from "vitest";
import { validateShiftForm, type ShiftFormValues } from "./shiftFieldRules";

const TODAY = "2026-10-20";
const valid: ShiftFormValues = {
  staffId: "st-bs1",
  date: "2026-10-21",
  startTime: "08:00",
  endTime: "12:00",
  roomId: "rm-k2",
  templateId: null,
};

describe("validateShiftForm", () => {
  it("hợp lệ thì không có lỗi", () => {
    expect(validateShiftForm(valid, TODAY, { requireStaff: true })).toEqual({});
  });

  it("thiếu trường -> MSG-12 đúng ô", () => {
    const errors = validateShiftForm(
      {
        staffId: "",
        date: "",
        startTime: "",
        endTime: "",
        roomId: "",
        templateId: null,
      },
      TODAY,
      { requireStaff: true },
    );
    expect(errors).toEqual({
      staffId: "MSG-12",
      date: "MSG-12",
      startTime: "MSG-12",
      endTime: "MSG-12",
      roomId: "MSG-12",
    });
  });

  it("khi sửa không bắt buộc nhân viên", () => {
    expect(
      validateShiftForm({ ...valid, staffId: "" }, TODAY, {
        requireStaff: false,
      }),
    ).toEqual({});
  });

  it("kết thúc không sau bắt đầu -> MSG-34 ở ô kết thúc", () => {
    for (const endTime of ["08:00", "07:59"]) {
      expect(
        validateShiftForm({ ...valid, endTime }, TODAY, { requireStaff: true }),
      ).toEqual({ endTime: "MSG-34" });
    }
  });

  it("giờ không theo bước 15 phút -> MSG-34 đúng ô", () => {
    expect(
      validateShiftForm(
        { ...valid, startTime: "08:07", endTime: "08:23" },
        TODAY,
        {
          requireStaff: true,
        },
      ),
    ).toEqual({ startTime: "MSG-34", endTime: "MSG-34" });
    expect(
      validateShiftForm({ ...valid, endTime: "12:10" }, TODAY, {
        requireStaff: true,
      }),
    ).toEqual({ endTime: "MSG-34" });
  });

  it("mẫu ca được dùng làm nguồn giờ, không áp dụng lại bước giờ tùy chỉnh", () => {
    expect(
      validateShiftForm(
        {
          ...valid,
          templateId: "template-1",
          startTime: "07:05",
          endTime: "11:55",
        },
        TODAY,
        { requireStaff: true, templateSelected: true },
      ),
    ).toEqual({});
  });

  it("ca ngắn hơn 30 phút hoặc dài hơn 12 giờ bị chặn", () => {
    for (const endTime of ["08:15", "20:15"]) {
      expect(
        validateShiftForm({ ...valid, endTime }, TODAY, { requireStaff: true }),
      ).toEqual({ endTime: "MSG-34" });
    }
    expect(
      validateShiftForm({ ...valid, endTime: "08:30" }, TODAY, {
        requireStaff: true,
      }),
    ).toEqual({});
    expect(
      validateShiftForm({ ...valid, endTime: "20:00" }, TODAY, {
        requireStaff: true,
      }),
    ).toEqual({});
  });

  it("ngày không tồn tại hoặc quá 365 ngày tới bị chặn", () => {
    for (const date of ["2026-02-31", "2027-10-21"]) {
      expect(
        validateShiftForm({ ...valid, date }, TODAY, { requireStaff: true }),
      ).toEqual({ date: "MSG-34" });
    }
    expect(
      validateShiftForm({ ...valid, date: "2027-10-20" }, TODAY, {
        requireStaff: true,
      }),
    ).toEqual({});
  });

  it("ngày quá khứ bị chặn khi thêm và khi sửa; hôm nay hợp lệ", () => {
    for (const requireStaff of [true, false]) {
      expect(
        validateShiftForm({ ...valid, date: "2026-10-19" }, TODAY, {
          requireStaff,
        }),
      ).toEqual({ date: "MSG-34" });
    }
    expect(
      validateShiftForm({ ...valid, date: TODAY }, TODAY, {
        requireStaff: true,
      }),
    ).toEqual({});
  });
});
