import { describe, expect, it } from "vitest";
import { hasAvatarImageSignature } from "./avatarImageRules";

const PNG_HEAD = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_HEAD = [0xff, 0xd8, 0xff, 0xe0];
const WEBP_HEAD = [
  0x52, 0x49, 0x46, 0x46, 0x10, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
];

describe("hasAvatarImageSignature", () => {
  it("nhận ảnh có chữ ký đúng với MIME khai báo", async () => {
    await expect(
      hasAvatarImageSignature(
        new File([new Uint8Array(PNG_HEAD)], "a.png", { type: "image/png" }),
      ),
    ).resolves.toBe(true);
    await expect(
      hasAvatarImageSignature(
        new File([new Uint8Array(JPEG_HEAD)], "a.jpg", { type: "image/jpeg" }),
      ),
    ).resolves.toBe(true);
    await expect(
      hasAvatarImageSignature(
        new File([new Uint8Array(WEBP_HEAD)], "a.webp", { type: "image/webp" }),
      ),
    ).resolves.toBe(true);
  });

  it("loại file đặt tên .png nhưng nội dung là văn bản", async () => {
    const fake = new File(["not an image at all"], "avatar.png", {
      type: "image/png",
    });
    await expect(hasAvatarImageSignature(fake)).resolves.toBe(false);
  });

  it("loại JPEG bị khai báo là PNG và WebP thiếu chữ WEBP", async () => {
    const jpegAsPng = new File([new Uint8Array(JPEG_HEAD)], "a.png", {
      type: "image/png",
    });
    const riffOnly = new File(
      [new Uint8Array(WEBP_HEAD.slice(0, 8))],
      "a.webp",
      { type: "image/webp" },
    );
    await expect(hasAvatarImageSignature(jpegAsPng)).resolves.toBe(false);
    await expect(hasAvatarImageSignature(riffOnly)).resolves.toBe(false);
  });
});
