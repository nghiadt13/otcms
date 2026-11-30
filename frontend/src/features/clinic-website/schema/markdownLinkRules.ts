// Kiểm liên kết/ảnh Markdown khi đăng (khớp BE ContentInputValidator.validLinks):
// chỉ nhận http(s) có tên miền dạng "a.b" hoặc đường dẫn nội bộ "/...", không khoảng trắng.
const MARKDOWN_LINK = /!?\[[^\]]*\]\(([^)]*)\)/g;
const WEB_URL = /^https?:\/\/[^\s/?#.]+(?:\.[^\s/?#.]+)+(?:[/?#]\S*)?$/i;
const INTERNAL_PATH = /^\/(?!\/)\S+$/;

export function isValidMarkdownUrl(url: string): boolean {
  return WEB_URL.test(url) || INTERNAL_PATH.test(url);
}

/** Trả địa chỉ đầu tiên không hợp lệ (có thể là chuỗi rỗng), hoặc null khi mọi liên kết đều đúng. */
export function findInvalidMarkdownUrl(markdown: string): string | null {
  for (const match of markdown.matchAll(MARKDOWN_LINK)) {
    if (!isValidMarkdownUrl(match[1])) return match[1];
  }
  return null;
}
