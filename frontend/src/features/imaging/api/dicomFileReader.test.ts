import { describe, expect, it } from "vitest";
import { hasDicomPreamble, readDicomFiles } from "./dicomFileReader";

/** 128 byte preamble + "DICM" + phần thân giả, giống file Part 10 tối thiểu. */
function dicomBytes(magic = "DICM") {
  const bytes = new Uint8Array(132 + 8);
  for (let i = 0; i < magic.length; i++) bytes[128 + i] = magic.charCodeAt(i);
  return bytes;
}

describe("hasDicomPreamble", () => {
  it("nhận file có DICM ở byte 128, không cần đuôi .dcm", async () => {
    const file = new File([dicomBytes()], "IM0001");
    await expect(hasDicomPreamble(file)).resolves.toBe(true);
  });

  it("loại file ảnh hoặc file văn bản dù đặt đuôi .dcm", async () => {
    const jpg = new File([new Uint8Array(200).fill(255)], "photo.dcm");
    const text = new File(["hello world"], "notes.txt");
    await expect(hasDicomPreamble(jpg)).resolves.toBe(false);
    await expect(hasDicomPreamble(text)).resolves.toBe(false);
  });

  it("loại file ngắn hơn 132 byte", async () => {
    const short = new File([new Uint8Array(100)], "tiny");
    await expect(hasDicomPreamble(short)).resolves.toBe(false);
  });
});

describe("readDicomFiles", () => {
  it("vẫn đòi đuôi .dcm và kiểm DICM như trước", async () => {
    const [valid, wrongName] = await readDicomFiles(
      [new File([dicomBytes()], "a.dcm"), new File([dicomBytes()], "a.bin")],
      1,
    );
    expect(valid.valid).toBe(true);
    expect(wrongName.valid).toBe(false);
  });
});
