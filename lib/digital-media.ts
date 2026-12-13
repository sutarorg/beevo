import { InputError } from "@/lib/validation";
import { MAX_DIGITAL_ASSET_BYTES } from "@/lib/products";

export type DetectedDigitalAsset = { mimeType: string; extension: "pdf" | "zip" | "png" | "jpg" | "webp" | "txt" };

function looksLikeUtf8Text(buffer: Buffer) {
  if (!buffer.length || buffer.includes(0)) return false;
  const text = buffer.toString("utf8");
  if (text.includes("\ufffd")) return false;
  return !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text);
}

/** Detect the bytes, not the browser-declared MIME type or filename extension. */
export function detectDigitalAsset(buffer: Buffer, size: number, _filename: string): DetectedDigitalAsset {
  if (size <= 0 || size > MAX_DIGITAL_ASSET_BYTES || buffer.length !== size) throw new InputError("Digital asset must be larger than 0 bytes and no more than 50 MB", "file");
  if (buffer.subarray(0, 5).toString("ascii") === "%PDF-") return { mimeType: "application/pdf", extension: "pdf" };
  if (buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07)) return { mimeType: "application/zip", extension: "zip" };
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return { mimeType: "image/png", extension: "png" };
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return { mimeType: "image/jpeg", extension: "jpg" };
  if (buffer.length >= 12 && buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WEBP") return { mimeType: "image/webp", extension: "webp" };
  if (looksLikeUtf8Text(buffer)) return { mimeType: "text/plain", extension: "txt" };
  throw new InputError("That digital file type is not supported. Use a PDF, ZIP, EPUB, document package, image or text file.", "file");
}
