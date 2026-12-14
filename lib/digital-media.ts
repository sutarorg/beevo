import { InputError } from "@/lib/validation";
import { MAX_DIGITAL_ASSET_BYTES, MAX_VIDEO_BYTES } from "@/lib/products";

export type DetectedDigitalAsset = {
  mimeType: string;
  extension: "pdf" | "zip" | "png" | "jpg" | "webp" | "txt" | "mp4" | "mov" | "webm";
  isVideo: boolean;
};

function looksLikeUtf8Text(buffer: Buffer) {
  if (!buffer.length || buffer.includes(0)) return false;
  const text = buffer.toString("utf8");
  if (text.includes("\ufffd")) return false;
  return !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text);
}

function detectVideo(buffer: Buffer) {
  // WebM/Matroska files begin with the EBML marker. The bytes are checked
  // rather than trusting a browser MIME type or filename extension.
  if (buffer.length >= 4 && buffer.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) {
    return { mimeType: "video/webm", extension: "webm" as const };
  }
  // MP4 and QuickTime files carry an ISO-BMFF ftyp box at byte 4.
  if (buffer.length >= 12 && buffer.subarray(4, 8).toString("ascii") === "ftyp") {
    const brand = buffer.subarray(8, 12).toString("ascii");
    if (brand === "qt  ") return { mimeType: "video/quicktime", extension: "mov" as const };
    return { mimeType: "video/mp4", extension: "mp4" as const };
  }
  return null;
}

/** Detect bytes, not the browser-declared MIME type or filename extension. */
export function detectDigitalAsset(buffer: Buffer, size: number): DetectedDigitalAsset {
  if (size <= 0 || size > MAX_VIDEO_BYTES || buffer.length !== size) {
    throw new InputError(`Digital asset must be larger than 0 bytes and no more than ${MAX_VIDEO_BYTES / (1024 * 1024)} MB`, "file");
  }
  const video = detectVideo(buffer);
  if (video) return { ...video, isVideo: true };
  if (size > MAX_DIGITAL_ASSET_BYTES) {
    throw new InputError("Non-video digital assets must be 50 MB or smaller", "file");
  }
  if (buffer.subarray(0, 5).toString("ascii") === "%PDF-") return { mimeType: "application/pdf", extension: "pdf", isVideo: false };
  if (buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07)) return { mimeType: "application/zip", extension: "zip", isVideo: false };
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return { mimeType: "image/png", extension: "png", isVideo: false };
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return { mimeType: "image/jpeg", extension: "jpg", isVideo: false };
  if (buffer.length >= 12 && buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WEBP") return { mimeType: "image/webp", extension: "webp", isVideo: false };
  if (looksLikeUtf8Text(buffer)) return { mimeType: "text/plain", extension: "txt", isVideo: false };
  throw new InputError("That digital file type is not supported. Use a PDF, ZIP, video, image or text file.", "file");
}
