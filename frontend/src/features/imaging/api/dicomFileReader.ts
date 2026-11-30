import type { UploadDraft } from "../types/imaging";

/** File DICOM Part 10 có "DICM" ở byte 128 (sau preamble 128 byte). Chỉ đọc 132 byte đầu. */
export async function hasDicomPreamble(file: File): Promise<boolean> {
  const bytes = new Uint8Array(await file.slice(0, 132).arrayBuffer());
  return (
    bytes.length >= 132 &&
    String.fromCharCode(...bytes.slice(128, 132)) === "DICM"
  );
}

export async function readDicomFiles(
  files: File[],
  batch: number,
): Promise<UploadDraft["files"]> {
  return Promise.all(
    files.map(async (f) => {
      const valid =
        f.name.toLowerCase().endsWith(".dcm") && (await hasDicomPreamble(f));
      return { name: `Đợt ${batch} · ${f.name}`, size: f.size, valid };
    }),
  );
}
