import { InputError } from "@/lib/validation";
import { MAX_IMAGE_BYTES } from "@/lib/products";

export type DetectedImage = { mimeType: "image/jpeg" | "image/png" | "image/webp"; extension: "jpg" | "png" | "webp"; width: number | null; height: number | null };

function u32(buffer: Buffer, offset: number) { return buffer.readUInt32BE(offset); }

function jpegDimensions(buffer: Buffer) {
  let offset = 2;
  while (offset + 9 < buffer.length) {
    if (buffer[offset] !== 0xff) { offset += 1; continue; }
    const marker = buffer[offset + 1]; offset += 2;
    if (marker === 0xd8 || marker === 0xd9) continue;
    if (offset + 2 > buffer.length) break;
    const length = buffer.readUInt16BE(offset);
    if (marker >= 0xc0 && marker <= 0xc3 || marker >= 0xc5 && marker <= 0xc7 || marker >= 0xc9 && marker <= 0xcb || marker >= 0xcd && marker <= 0xcf) {
      if (offset + 7 > buffer.length) break;
      return { width: buffer.readUInt16BE(offset + 5), height: buffer.readUInt16BE(offset + 3) };
    }
    offset += length;
  }
  return { width: null, height: null };
}

export function detectImage(buffer: Buffer, declaredSize: number): DetectedImage {
  if (declaredSize <= 0 || declaredSize > MAX_IMAGE_BYTES || buffer.length !== declaredSize) throw new InputError("Image must be larger than 0 bytes and no more than 6 MB", "file");
  if (buffer.length >= 24 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return { mimeType: "image/png", extension: "png", width: u32(buffer, 16), height: u32(buffer, 20) };
  }
  if (buffer.length >= 12 && buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WEBP") {
    if (buffer.subarray(12, 16).toString("ascii") === "VP8X" && buffer.length >= 30) {
      const width = 1 + buffer[24] + (buffer[25] << 8) + (buffer[26] << 16);
      const height = 1 + buffer[27] + (buffer[28] << 8) + (buffer[29] << 16);
      return { mimeType: "image/webp", extension: "webp", width, height };
    }
    return { mimeType: "image/webp", extension: "webp", width: null, height: null };
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mimeType: "image/jpeg", extension: "jpg", ...jpegDimensions(buffer) };
  }
  throw new InputError("The uploaded file is not a valid JPG, PNG or WebP image", "file");
}

export function isUploadFile(value: FormDataEntryValue | null): value is File {
  // FormData can cross a runtime boundary in tests and in framework adapters;
  // duck-type the Web File rather than relying on one realm's constructor.
  return Boolean(value && typeof value === "object" && "arrayBuffer" in value && typeof (value as { type?: unknown }).type === "string");
}

export function safeOriginalFilename(value: string | undefined) {
  const basename = (value ?? "image").split(/[\\/]/).pop() ?? "image";
  return basename.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 160) || "image";
}
