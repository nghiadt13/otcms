// Chữ ký (magic bytes) của ảnh đại diện. MIME và đuôi file do trình duyệt đoán từ tên, nên file đổi
// đuôi vẫn qua nếu chỉ dựa vào đó. BE (MyAccountServiceImpl.validImage) cũng kiểm nội dung.

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_SIGNATURE = [0xff, 0xd8, 0xff];
const RIFF = [0x52, 0x49, 0x46, 0x46]; // "RIFF"
const WEBP = [0x57, 0x45, 0x42, 0x50]; // "WEBP", đứng sau 4 byte kích thước ở offset 4

function startsWithBytes(head: Uint8Array, offset: number, expected: number[]) {
  return expected.every((byte, index) => head[offset + index] === byte);
}

/** Đọc 12 byte đầu rồi so với chữ ký của MIME khai báo (PNG, JPEG hoặc WebP). */
export async function hasAvatarImageSignature(file: File): Promise<boolean> {
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  switch (file.type) {
    case "image/png":
      return startsWithBytes(head, 0, PNG_SIGNATURE);
    case "image/jpeg":
      return startsWithBytes(head, 0, JPEG_SIGNATURE);
    case "image/webp":
      return startsWithBytes(head, 0, RIFF) && startsWithBytes(head, 8, WEBP);
    default:
      return false;
  }
}
