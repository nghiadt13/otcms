import type { ApiFieldError } from "@/lib/api/apiError";
import { isValidEmail } from "@/lib/domain/emailFormat";
import { isValidHotline } from "@/lib/domain/phoneFormat";
import { formatAppMessage } from "@/lib/messages/appMessages";
import type {
  WebsiteContentCreatePayload,
  WebsiteContentDetail,
  WebsiteContentType,
  WebsiteContentUpdatePayload,
} from "../types/websiteContentAdmin";
import { findInvalidMarkdownUrl } from "./markdownLinkRules";

// Validator thuần + chuyển đổi form <-> payload. Khóa lỗi trùng `fieldErrors` của API:
// title, body, body.clinicName, body.address, body.hotline, body.email,
// body.openingHours, imageUrl, file.

export type ClinicFormFields = {
  clinicName: string;
  address: string;
  hotline: string;
  email: string;
  /** Mỗi dòng một khung giờ. */
  openingHours: string;
};

export type WebsiteContentForm = {
  type: WebsiteContentType | "";
  title: string;
  /** Markdown (Bài viết, Trang giới thiệu). */
  body: string;
  imageUrl: string | null;
  clinic: ClinicFormFields;
};

export type WebsiteContentFormErrors = Record<string, string>;

export const emptyClinicFields = (): ClinicFormFields => ({
  clinicName: "",
  address: "",
  hotline: "",
  email: "",
  openingHours: "",
});

export const emptyWebsiteContentForm = (): WebsiteContentForm => ({
  type: "",
  title: "",
  body: "",
  imageUrl: null,
  clinic: emptyClinicFields(),
});

// Trần độ dài khớp BE (ClinicContentServiceImpl, ContentInputValidator).
export const WEBSITE_LIMITS = {
  title: 200,
  body: 100000,
  clinicName: 200,
  address: 1000,
  hotline: 20,
  email: 254,
  openingHoursLines: 30,
  openingHoursLine: 200,
} as const;

const required = () => formatAppMessage("MSG-69");

const splitLines = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

const tooLong = (max: number) => `Tối đa ${max} ký tự.`;

export function validateWebsiteContentForm(
  form: WebsiteContentForm,
): WebsiteContentFormErrors {
  const errors: WebsiteContentFormErrors = {};
  if (!form.type) errors.type = "Chọn loại nội dung để đăng.";
  if (!form.title.trim()) errors.title = required();
  else if (form.title.trim().length > WEBSITE_LIMITS.title)
    errors.title = tooLong(WEBSITE_LIMITS.title);
  if (form.type === "CLINIC_INFO") {
    const { clinic } = form;
    const name = clinic.clinicName.trim();
    if (!name) errors["body.clinicName"] = required();
    else if (name.length > WEBSITE_LIMITS.clinicName)
      errors["body.clinicName"] = tooLong(WEBSITE_LIMITS.clinicName);
    const address = clinic.address.trim();
    if (!address) errors["body.address"] = required();
    else if (address.length > WEBSITE_LIMITS.address)
      errors["body.address"] = tooLong(WEBSITE_LIMITS.address);
    const hotline = clinic.hotline.trim();
    if (!hotline) errors["body.hotline"] = required();
    else if (
      hotline.length > WEBSITE_LIMITS.hotline ||
      !isValidHotline(hotline)
    )
      errors["body.hotline"] =
        "Hotline chưa đúng: nhập số di động 10 chữ số, số bàn bắt đầu bằng 02 hoặc tổng đài 1800/1900.";
    const email = clinic.email.trim();
    if (email && !isValidEmail(email))
      errors["body.email"] =
        "Email chưa đúng định dạng, ví dụ lienhe@phongkham.vn.";
    const hours = splitLines(clinic.openingHours);
    if (hours.length === 0)
      errors["body.openingHours"] =
        "Nhập ít nhất một khung giờ mở cửa, mỗi dòng một khung giờ.";
    else if (hours.length > WEBSITE_LIMITS.openingHoursLines)
      errors["body.openingHours"] =
        `Tối đa ${WEBSITE_LIMITS.openingHoursLines} dòng giờ mở cửa.`;
    else if (
      hours.some((line) => line.length > WEBSITE_LIMITS.openingHoursLine)
    )
      errors["body.openingHours"] =
        `Mỗi dòng giờ mở cửa tối đa ${WEBSITE_LIMITS.openingHoursLine} ký tự.`;
  } else if (form.type) {
    if (!form.body.trim()) errors.body = required();
    else if (form.body.trim().length > WEBSITE_LIMITS.body)
      errors.body = tooLong(WEBSITE_LIMITS.body);
    else if (findInvalidMarkdownUrl(form.body) !== null)
      errors.body =
        "Có liên kết hoặc ảnh chưa đúng: chỉ nhận địa chỉ http(s) đầy đủ như https://phongkham.vn hoặc đường dẫn bắt đầu bằng /, không có khoảng trắng.";
  }
  return errors;
}

/** Lỗi `fieldErrors` của API → thông báo theo ô; `file` giữ nguyên để ô ảnh hiển thị. */
export function fieldErrorsToFormErrors(
  fieldErrors: ApiFieldError[] | undefined,
): WebsiteContentFormErrors {
  const errors: WebsiteContentFormErrors = {};
  for (const { field, code } of fieldErrors ?? [])
    errors[field] ??= formatAppMessage(code);
  return errors;
}

function clinicBody(form: WebsiteContentForm) {
  const { clinic } = form;
  return {
    clinicName: clinic.clinicName.trim(),
    address: clinic.address.trim(),
    hotline: clinic.hotline.trim(),
    email: clinic.email.trim(),
    openingHours: splitLines(clinic.openingHours),
  };
}

/** Form đã qua `validateWebsiteContentForm` → payload POST. */
export function toCreatePayload(
  form: WebsiteContentForm,
): WebsiteContentCreatePayload {
  const title = form.title.trim();
  if (form.type === "CLINIC_INFO")
    return { type: "CLINIC_INFO", title, body: clinicBody(form) };
  if (form.type === "HEALTH_ARTICLE")
    return {
      type: "HEALTH_ARTICLE",
      title,
      body: form.body,
      imageUrl: form.imageUrl,
    };
  if (form.type === "ABOUT_PAGE")
    return { type: "ABOUT_PAGE", title, body: form.body };
  throw new Error("Chưa chọn loại nội dung.");
}

/** Payload PUT: không gửi `type`; `imageUrl` chỉ cho Bài viết. */
export function toUpdatePayload(
  form: WebsiteContentForm,
): WebsiteContentUpdatePayload {
  const title = form.title.trim();
  if (form.type === "CLINIC_INFO") return { title, body: clinicBody(form) };
  if (form.type === "HEALTH_ARTICLE")
    return { title, body: form.body, imageUrl: form.imageUrl };
  return { title, body: form.body };
}

export function fromDetail(detail: WebsiteContentDetail): WebsiteContentForm {
  const form = {
    ...emptyWebsiteContentForm(),
    type: detail.type,
    title: detail.title,
  };
  if (detail.type === "CLINIC_INFO")
    return {
      ...form,
      clinic: {
        clinicName: detail.body.clinicName,
        address: detail.body.address,
        hotline: detail.body.hotline,
        email: detail.body.email,
        openingHours: detail.body.openingHours.join("\n"),
      },
    };
  if (detail.type === "HEALTH_ARTICLE")
    return { ...form, body: detail.body, imageUrl: detail.imageUrl };
  return { ...form, body: detail.body };
}

/** Đã nhập nội dung riêng của loại hiện tại (đổi loại sẽ làm mất); tiêu đề không tính. */
export function hasTypeSpecificContent(form: WebsiteContentForm): boolean {
  return (
    form.body.trim() !== "" ||
    form.imageUrl !== null ||
    Object.values(form.clinic).some((value) => value.trim() !== "")
  );
}
