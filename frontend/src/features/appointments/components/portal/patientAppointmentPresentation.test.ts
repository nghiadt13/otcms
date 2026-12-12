import { describe, expect, it } from "vitest";
import { formatCurrencyVnd } from "@/lib/format/formatCurrencyVnd";
import {
  cancelledRefundNotice,
  appointmentDetailTitle,
  appointmentSentenceTime,
  appointmentWhenLabel,
  examFeeLabel,
  patientOfLabel,
  refundNotice,
  visitHrefOf,
} from "./patientAppointmentPresentation";

// 23/10/2026 là thứ sáu theo lịch VN.
const START = "2026-10-23T08:30:00+07:00";

describe("patientAppointmentPresentation", () => {
  it("ghi thứ, ngày và giờ theo giờ Việt Nam", () => {
    expect(appointmentWhenLabel(START)).toBe("Thứ sáu, 23/10/2026 · 08:30");
    expect(appointmentDetailTitle(START)).toBe("Lịch khám ngày 23/10/2026");
    expect(appointmentSentenceTime(START)).toBe("08:30 thứ sáu 23/10/2026");
  });

  it("luôn ghi người khám kèm quan hệ", () => {
    expect(
      patientOfLabel({
        id: "p",
        fullName: "Nguyễn Thị Lan",
        relationship: "PARENT",
      }),
    ).toBe("Nguyễn Thị Lan · Cha/Mẹ");
  });

  it("phí ghi số tiền và trạng thái bằng chữ", () => {
    expect(examFeeLabel({ amount: 200000, status: "PENDING_PAYMENT" })).toBe(
      `Phí khám ${formatCurrencyVnd(200000)} · Chưa thanh toán`,
    );
    expect(examFeeLabel({ amount: 200000, status: "PAID" })).toContain(
      "Đã thanh toán",
    );
  });

  it("câu không hoàn tiền (BR-53) ghi đúng số tiền đã trả", () => {
    expect(refundNotice({ amount: 200000, status: "PAID" })).toBe(
      `Phí khám ${formatCurrencyVnd(200000)} đã thanh toán trực tuyến sẽ không được hoàn lại.`,
    );
  });

  it("đường tới lượt khám chỉ có khi lịch có lượt khám", () => {
    expect(visitHrefOf(null)).toBeNull();
    expect(visitHrefOf("vis-an-today")).toBe("/portal/visits/vis-an-today");
  });

  it("cancelledRefundNotice: lịch đã hủy có phí chờ hoàn hoặc đã hoàn thì nói rõ, trường hợp khác thì không", () => {
    const fee = (status: "PAID" | "REFUND_PENDING" | "REFUNDED") => ({
      amount: 3000,
      status,
    });
    expect(cancelledRefundNotice("CANCELLED", fee("REFUND_PENDING"))).toContain(
      `phí khám ${formatCurrencyVnd(3000)} đã thanh toán đang chờ hoàn lại`,
    );
    expect(cancelledRefundNotice("CANCELLED", fee("REFUNDED"))).toContain(
      "đã được hoàn lại cho bạn",
    );
    expect(cancelledRefundNotice("CANCELLED", fee("PAID"))).toBeNull();
    expect(cancelledRefundNotice("BOOKED", fee("REFUND_PENDING"))).toBeNull();
  });

  it("cancelledRefundNotice: nói theo cách nhận tiền và phản hồi của bệnh nhân", () => {
    const fee = (status: "REFUND_PENDING" | "REFUNDED") => ({
      amount: 3000,
      status,
    });
    const bank = {
      method: "BANK_TRANSFER" as const,
      status: "REFUNDED" as const,
      pickupDate: null,
      bankShortName: "VCB",
      maskedAccountNumber: "****6789",
      receiptStatus: null,
    };
    expect(
      cancelledRefundNotice("CANCELLED", fee("REFUND_PENDING"), {
        ...bank,
        method: "COUNTER",
        status: "REFUND_PENDING",
        pickupDate: "2026-12-15",
        bankShortName: null,
        maskedAccountNumber: null,
      }),
    ).toContain("vào ngày 15/12/2026");
    const counterPaid = {
      ...bank,
      method: "COUNTER" as const,
      pickupDate: "2026-12-15",
      bankShortName: null,
      maskedAccountNumber: null,
    };
    expect(
      cancelledRefundNotice("CANCELLED", fee("REFUNDED"), counterPaid),
    ).toContain("tại quầy. Vui lòng xác nhận bên dưới");
    expect(
      cancelledRefundNotice("CANCELLED", fee("REFUNDED"), {
        ...counterPaid,
        receiptStatus: "RECEIVED",
      }),
    ).toContain("Bạn đã xác nhận đã nhận được tiền");
    expect(
      cancelledRefundNotice("CANCELLED", fee("REFUND_PENDING"), {
        ...bank,
        status: "REFUND_PENDING",
      }),
    ).toContain("qua chuyển khoản tới tài khoản VCB ****6789");
    expect(cancelledRefundNotice("CANCELLED", fee("REFUNDED"), bank)).toContain(
      "xác nhận bên dưới",
    );
    expect(
      cancelledRefundNotice("CANCELLED", fee("REFUNDED"), {
        ...bank,
        receiptStatus: "NOT_RECEIVED",
      }),
    ).toContain("chưa nhận được tiền");
  });
});
