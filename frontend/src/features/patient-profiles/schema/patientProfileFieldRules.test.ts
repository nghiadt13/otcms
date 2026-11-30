import { describe, expect, it } from "vitest";
import type { PatientProfileDetail } from "../types/patientProfile";
import { normalizePhone } from "./patientProfileFieldChecks";
import {
  CREATE_PROFILE_FIELDS,
  EDITABLE_FIELDS_AFTER_VISIT,
  isProfileFieldName,
  validateProfileFields,
  type ProfileFieldValues,
} from "./patientProfileFieldRules";
import {
  createRequestFromValues,
  updateRequestFromValues,
  valuesFromDetail,
  valuesFromRequest,
} from "./patientProfileRequestMapping";

const TODAY = new Date(2026, 9, 24, 12);

const VALID: ProfileFieldValues = {
  relationship: "CHILD",
  fullName: "Nguyễn Gia Bảo",
  dateOfBirth: "14/02/2018",
  sex: "MALE",
  phone: "0933 445 566",
  address: "45 Nguyễn Huệ, Quận 1",
  citizenId: "",
  identityDocumentType: "CCCD",
  email: "",
};

describe("validateProfileFields", () => {
  it("chấp nhận bộ giá trị đầy đủ, trường tùy chọn để trống", () => {
    expect(validateProfileFields(VALID, CREATE_PROFILE_FIELDS, TODAY)).toEqual(
      {},
    );
  });

  it("báo đúng trường sai bằng câu gợi ý dưới ô", () => {
    const errors = validateProfileFields(
      {
        ...VALID,
        relationship: "",
        fullName: "A",
        sex: "",
        phone: "12345",
        citizenId: "AB",
        email: "ten@",
      },
      CREATE_PROFILE_FIELDS,
      TODAY,
    );
    expect(errors).toEqual({
      relationship: "Chọn quan hệ với bạn.",
      fullName: "Họ và tên gồm ít nhất hai chữ, không có số.",
      sex: "Chọn giới tính.",
      phone:
        "Nhập số di động Việt Nam: 9 chữ số sau +84, bắt đầu bằng 3, 5, 7, 8 hoặc 9.",
      citizenId: "CCCD gồm đúng 12 chữ số.",
      email: "Email chưa đúng định dạng, ví dụ ten@example.com.",
    });
  });

  it("tên có số bị từ chối, tên có dấu tiếng Việt được chấp nhận", () => {
    expect(
      validateProfileFields({ ...VALID, fullName: "Nguyễn Văn 2" }, [
        "fullName",
      ]),
    ).toEqual({ fullName: "Họ và tên gồm ít nhất hai chữ, không có số." });
    expect(
      validateProfileFields({ ...VALID, fullName: "Đặng Thị Ỷ" }, ["fullName"]),
    ).toEqual({});
  });

  it("địa chỉ bắt buộc và có giới hạn độ dài", () => {
    expect(
      validateProfileFields({ ...VALID, address: "   " }, ["address"]),
    ).toEqual({ address: "Nhập địa chỉ." });
    expect(
      validateProfileFields({ ...VALID, address: "a".repeat(256) }, [
        "address",
      ]),
    ).toEqual({ address: "Địa chỉ tối đa 255 ký tự." });
  });

  it("số điện thoại bỏ khoảng trắng, phải bắt đầu bằng 0 và đủ 10 số", () => {
    expect(normalizePhone("0912 345.678")).toBe("0912345678");
    expect(
      validateProfileFields({ ...VALID, phone: "0912 345 678" }, ["phone"]),
    ).toEqual({});
    expect(validateProfileFields({ ...VALID, phone: "" }, ["phone"])).toEqual({
      phone: "Nhập số điện thoại.",
    });
  });

  it("số định danh và email tùy chọn: rỗng thì hợp lệ, sai dạng thì báo", () => {
    expect(
      validateProfileFields(
        { ...VALID, citizenId: "079098001234", email: "" },
        ["citizenId", "email"],
      ),
    ).toEqual({});
    expect(
      validateProfileFields({ ...VALID, email: "an@example.com" }, ["email"]),
    ).toEqual({});
  });

  it("chỉ kiểm tra các trường được yêu cầu", () => {
    expect(
      validateProfileFields({ ...VALID, fullName: "" }, ["phone"]),
    ).toEqual({});
  });
});

describe("isProfileFieldName", () => {
  it("nhận đúng tên trường của hồ sơ, loại tên lạ", () => {
    expect(isProfileFieldName("phone")).toBe(true);
    expect(isProfileFieldName("relationship")).toBe(true);
    expect(isProfileFieldName("conditions")).toBe(false);
  });
});

describe("createRequestFromValues", () => {
  it("đổi ngày sang ISO, chỉ gửi trường BE nhận, số định danh rỗng thì bỏ cả loại giấy tờ", () => {
    expect(createRequestFromValues(VALID)).toEqual({
      relationship: "CHILD",
      fullName: "Nguyễn Gia Bảo",
      dateOfBirth: "2018-02-14",
      sex: "MALE",
      citizenId: undefined,
      identityDocumentType: undefined,
    });
  });

  it("từ chối gửi khi chưa chọn quan hệ hoặc giới tính", () => {
    expect(() =>
      createRequestFromValues({ ...VALID, relationship: "" }),
    ).toThrow("Thiếu quan hệ hoặc giới tính");
    expect(() => createRequestFromValues({ ...VALID, sex: "" })).toThrow(
      "Thiếu quan hệ hoặc giới tính",
    );
  });
});

describe("updateRequestFromValues", () => {
  it("chỉ gồm các trường được phép sửa, ô rỗng thành null", () => {
    expect(
      updateRequestFromValues({ ...VALID, email: "  ", citizenId: "" }, [
        "phone",
        "email",
        "citizenId",
      ]),
    ).toEqual({ phone: "0933445566", email: null, citizenId: null });
  });
});

describe("valuesFromDetail và valuesFromRequest", () => {
  const detail: PatientProfileDetail = {
    id: "5c1e7a20-1f3b-4c8d-9e2a-0b7d6c5a4f02",
    patientCode: "BN-000456",
    relationship: "PARENT",
    fullName: "Nguyễn Thị Lan",
    dateOfBirth: "1936-03-14",
    sex: "FEMALE",
    phone: "0987654321",
    address: null,
    citizenId: "079136001234",
    email: null,
    hasVisits: true,
    editableFields: [...EDITABLE_FIELDS_AFTER_VISIT],
    allowedActions: ["update", "unlink", "editHistory"],
  };

  it("đổi hai chiều giữa ngày ISO và dd/mm/yyyy, ô null thành chuỗi rỗng", () => {
    const values = valuesFromDetail(detail);
    expect(values).toMatchObject({
      dateOfBirth: "14/03/1936",
      address: "",
      email: "",
      citizenId: "079136001234",
    });
    expect(valuesFromRequest({ dateOfBirth: "1936-03-14" }).dateOfBirth).toBe(
      "14/03/1936",
    );
  });

  it("nạp số +84 vào form sửa và gửi lại đúng số nội địa", () => {
    const values = valuesFromDetail({ ...detail, phone: "+84987654321" });
    expect(values.phone).toBe("0987654321");
    expect(validateProfileFields(values, ["phone"])).toEqual({});
    expect(updateRequestFromValues(values, ["phone"])).toEqual({
      phone: "0987654321",
    });
  });

  it("thân request thiếu trường thì giá trị form là rỗng", () => {
    expect(valuesFromRequest({ relationship: "SELF" })).toEqual({
      relationship: "SELF",
      fullName: "",
      dateOfBirth: "",
      sex: "",
      phone: "",
      address: "",
      citizenId: "",
      identityDocumentType: "CCCD",
      email: "",
    });
  });

  it("hồ sơ đã khám không cho sửa họ tên và ngày sinh", () => {
    expect(EDITABLE_FIELDS_AFTER_VISIT).toEqual([
      "sex",
      "phone",
      "address",
      "citizenId",
      "email",
    ]);
  });
});

describe("hồ sơ có hộ chiếu hoặc mã định danh (không phải 12 số)", () => {
  const passportDetail: PatientProfileDetail = {
    id: "5c1e7a20-1f3b-4c8d-9e2a-0b7d6c5a4f09",
    patientCode: "",
    relationship: "SELF",
    fullName: "Trần Văn Bình",
    dateOfBirth: "1990-05-20",
    sex: "MALE",
    phone: "+84912345678",
    address: "Hà Nội",
    citizenId: "C1234567",
    identityDocumentType: "PASSPORT",
    email: null,
    hasVisits: false,
    editableFields: [...EDITABLE_FIELDS_AFTER_VISIT],
    allowedActions: ["update", "editHistory"],
  };

  it("form sửa nạp đúng loại giấy tờ và không báo lỗi 12 số", () => {
    const values = valuesFromDetail(passportDetail);
    expect(values.identityDocumentType).toBe("PASSPORT");
    expect(values.citizenId).toBe("C1234567");
    expect(
      validateProfileFields(values, EDITABLE_FIELDS_AFTER_VISIT, TODAY),
    ).toEqual({});
    expect(updateRequestFromValues(values, ["citizenId"])).toEqual({
      citizenId: "C1234567",
    });
  });

  it("số hộ chiếu quá ngắn vẫn bị báo theo luật của loại hộ chiếu", () => {
    const values = {
      ...valuesFromDetail(passportDetail),
      citizenId: "C12",
    };
    expect(validateProfileFields(values, ["citizenId"], TODAY)).toEqual({
      citizenId: "Số hộ chiếu gồm 6–20 chữ hoặc số, không có khoảng trắng.",
    });
  });

  it("thiếu loại giấy tờ trong hồ sơ thì coi là CCCD", () => {
    const values = valuesFromDetail({
      ...passportDetail,
      identityDocumentType: null,
    });
    expect(values.identityDocumentType).toBe("CCCD");
  });

  it("form thêm người thân gửi kèm loại giấy tờ đi với số", () => {
    expect(
      createRequestFromValues({
        ...VALID,
        citizenId: "079098001234",
      }),
    ).toMatchObject({
      citizenId: "079098001234",
      identityDocumentType: "CCCD",
    });
  });

  it("họ tên gửi đi đã gộp khoảng trắng", () => {
    expect(
      createRequestFromValues({ ...VALID, fullName: " Nguyễn   Gia  Bảo " })
        .fullName,
    ).toBe("Nguyễn Gia Bảo");
  });
});
