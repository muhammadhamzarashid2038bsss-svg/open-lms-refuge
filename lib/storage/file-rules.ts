// Shared by the server and the phone. This file does not import Node-only
// modules, so the learner page can use the same size and structure checks.
// The filename is never trusted. The server checks the stored bytes again.
// A cut-off photo can start with the right signature and still be unusable.
// The structure check below catches that. It does not fully decode the picture
// or the PDF, so a damaged image inside a well-formed container can still pass.

export const MAX_SUBMISSION_BYTES = 1024 * 1024;

// A phone photo of a worksheet fits under this. WebP can claim a huge picture
// in a small file, so decoding stops at 16 million pixels.
export const MAX_DECODED_PIXELS = 16_000_000;

export const SUBMISSION_FILE_INVALID = "This file appears incomplete or invalid. It was not stored.";

// A weak link may need a few minutes to send 1 MB. The link then dies.
export const PUT_URL_SECONDS = 10 * 60;
export const GET_URL_SECONDS = 2 * 60;

export const ALLOWED_SUBMISSION_MIMES = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;

export type AllowedSubmissionMime = (typeof ALLOWED_SUBMISSION_MIMES)[number];

const CLIENT_SUBMISSION_ID = /^[A-Za-z0-9_-]{8,80}$/;
const SHA256_HEX = /^[0-9a-f]{64}$/;

export type ClaimRejection = "TOO_LARGE" | "UNSUPPORTED_TYPE" | "INVALID";

export type SubmissionClaim = {
  clientSubmissionId: string;
  assignmentId: string;
  learnerId: string;
  deviceId: string;
  byteSize: number;
  mimeType: AllowedSubmissionMime;
  checksumSha256: string;
  createdOffline: boolean;
};

export function normalizeChecksum(value: string): string | null {
  const hex = value.trim().toLowerCase();
  return SHA256_HEX.test(hex) ? hex : null;
}

export function mimeBase(value: string): string {
  return value.split(";", 1)[0]?.trim().toLowerCase() ?? "";
}

export function isAllowedMime(value: string): value is AllowedSubmissionMime {
  return (ALLOWED_SUBMISSION_MIMES as readonly string[]).includes(mimeBase(value));
}

function startsWith(bytes: Uint8Array, signature: readonly number[]): boolean {
  if (bytes.length < signature.length) return false;
  return signature.every((byte, index) => bytes[index] === byte);
}

function asciiPrefix(bytes: Uint8Array): string {
  let start = 0;
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) start = 3;
  let text = "";
  const end = Math.min(bytes.length, start + 64);
  for (let index = start; index < end; index += 1) {
    const byte = bytes[index] ?? 0;
    if (byte < 9 || (byte > 13 && byte < 32) || byte > 126) break;
    text += String.fromCharCode(byte);
  }
  return text.trimStart().toLowerCase();
}

function isDangerous(bytes: Uint8Array): boolean {
  if (startsWith(bytes, [0x4d, 0x5a])) return true;
  if (startsWith(bytes, [0x7f, 0x45, 0x4c, 0x46])) return true;
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]) || startsWith(bytes, [0x50, 0x4b, 0x05, 0x06]) || startsWith(bytes, [0x50, 0x4b, 0x07, 0x08])) return true;
  if (startsWith(bytes, [0x1f, 0x8b])) return true;
  if (startsWith(bytes, [0x52, 0x61, 0x72, 0x21])) return true;
  if (startsWith(bytes, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])) return true;
  const text = asciiPrefix(bytes);
  return text.startsWith("<svg") || text.startsWith("<html") || text.startsWith("<!doctype") || text.startsWith("<?xml") || text.startsWith("<script");
}

// Magic bytes, not the browser's MIME label. Unknown and dangerous files are refused.
export function sniffSubmissionMime(bytes: Uint8Array): AllowedSubmissionMime | null {
  if (isDangerous(bytes)) return null;
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46])) return "application/pdf";
  return null;
}

export function assessSubmissionClaim(
  input: Record<string, unknown> & { isUuid: (value: string) => boolean },
): { ok: true; claim: SubmissionClaim } | { ok: false; code: ClaimRejection; error: string } {
  if (typeof input.clientSubmissionId !== "string" || !CLIENT_SUBMISSION_ID.test(input.clientSubmissionId)) {
    return { ok: false, code: "INVALID", error: "This upload id is not valid." };
  }
  if (typeof input.assignmentId !== "string" || !input.isUuid(input.assignmentId)) {
    return { ok: false, code: "INVALID", error: "That assignment was not found." };
  }
  if (typeof input.learnerId !== "string" || !input.isUuid(input.learnerId)) {
    return { ok: false, code: "INVALID", error: "That learner was not found." };
  }
  if (typeof input.deviceId !== "string" || !input.isUuid(input.deviceId)) {
    return { ok: false, code: "INVALID", error: "This phone was not recognized." };
  }
  if (typeof input.byteSize !== "number" || !Number.isSafeInteger(input.byteSize) || input.byteSize < 1) {
    return { ok: false, code: "INVALID", error: "The file size is not valid." };
  }
  if (input.byteSize > MAX_SUBMISSION_BYTES) {
    return { ok: false, code: "TOO_LARGE", error: "This file is too large. The limit is 1 MB." };
  }
  if (typeof input.mimeType !== "string" || !isAllowedMime(input.mimeType)) {
    return { ok: false, code: "UNSUPPORTED_TYPE", error: "This file type is not allowed. Use a JPEG, PNG, WebP, or PDF." };
  }
  if (typeof input.checksumSha256 !== "string") {
    return { ok: false, code: "INVALID", error: "The file checksum is missing." };
  }
  const checksumSha256 = normalizeChecksum(input.checksumSha256);
  if (!checksumSha256) return { ok: false, code: "INVALID", error: "The file checksum is not valid." };
  if (typeof input.createdOffline !== "boolean") {
    return { ok: false, code: "INVALID", error: "Say whether this file was saved on the phone." };
  }
  return {
    ok: true,
    claim: {
      clientSubmissionId: input.clientSubmissionId,
      assignmentId: input.assignmentId.toLowerCase(),
      learnerId: input.learnerId.toLowerCase(),
      deviceId: input.deviceId.toLowerCase(),
      byteSize: input.byteSize,
      mimeType: mimeBase(input.mimeType) as AllowedSubmissionMime,
      checksumSha256,
      createdOffline: input.createdOffline,
    },
  };
}

// Returns the homework type only when the container itself is complete enough
// to store. Null means the bytes are incomplete, malformed, or not a supported
// homework file. Course resources do not use this function.
export function validateSubmissionBytes(bytes: Uint8Array): AllowedSubmissionMime | null {
  if (isJpegContainer(bytes)) return "image/jpeg";
  if (isPngContainer(bytes)) return "image/png";
  if (isWebpContainer(bytes)) return "image/webp";
  if (isPdfContainer(bytes)) return "application/pdf";
  return null;
}

const SOF_MARKERS = new Set<number>([
  0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
]);

function isJpegContainer(bytes: Uint8Array): boolean {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return false;
  let offset = 2;
  let frames = 0;
  let scans = 0;
  while (offset < bytes.length) {
    if (bytes[offset] !== 0xff) return false;
    while (offset < bytes.length && bytes[offset] === 0xff) offset += 1;
    if (offset >= bytes.length) return false;
    const marker = bytes[offset]!;
    offset += 1;
    if (marker === 0x00 || marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7)) return false;
    if (marker === 0x01) continue;
    if (marker === 0xd9) return frames > 0 && scans > 0 && offset === bytes.length;
    if (offset + 2 > bytes.length) return false;
    const length = (bytes[offset]! << 8) | bytes[offset + 1]!;
    if (length < 2 || offset + length > bytes.length) return false;
    if (marker === 0xda) {
      if (frames < 1 || !validSos(bytes, offset, length)) return false;
      scans += 1;
      offset += length;
      const next = readJpegEntropy(bytes, offset);
      if (next === null) return false;
      offset = next;
      continue;
    }
    if (SOF_MARKERS.has(marker)) {
      if (!validSof(bytes, offset, length)) return false;
      frames += 1;
    }
    offset += length;
  }
  return false;
}

function validSof(bytes: Uint8Array, offset: number, length: number): boolean {
  if (length < 8) return false;
  const height = (bytes[offset + 3]! << 8) | bytes[offset + 4]!;
  const width = (bytes[offset + 5]! << 8) | bytes[offset + 6]!;
  const components = bytes[offset + 7]!;
  if (width < 1 || height < 1 || components < 1 || components > 4) return false;
  return length === 8 + 3 * components;
}

function validSos(bytes: Uint8Array, offset: number, length: number): boolean {
  if (length < 8) return false;
  const components = bytes[offset + 2]!;
  if (components < 1 || components > 4) return false;
  return length === 6 + 2 * components;
}

// Compressed scan data may contain FF 00 (a stuffed FF) and restart markers.
// Those are not new segments. The next real marker ends the scan.
function readJpegEntropy(bytes: Uint8Array, start: number): number | null {
  let offset = start;
  while (offset < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    let markerAt = offset + 1;
    while (markerAt < bytes.length && bytes[markerAt] === 0xff) markerAt += 1;
    if (markerAt >= bytes.length) return null;
    const marker = bytes[markerAt]!;
    if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset = markerAt + 1;
      continue;
    }
    return markerAt - 1;
  }
  return null;
}

function isPngContainer(bytes: Uint8Array): boolean {
  if (!startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return false;
  let offset = 8;
  let seenIdat = false;
  let idatOpen = false;
  let sawEnd = false;
  let first = true;
  while (offset < bytes.length) {
    if (offset + 12 > bytes.length) return false;
    const length = readU32be(bytes, offset);
    if (length > bytes.length - offset - 12) return false;
    const typeStart = offset + 4;
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    const type = asciiAt(bytes, typeStart, 4);
    if (crc32(bytes.subarray(typeStart, dataEnd)) !== readU32be(bytes, dataEnd)) return false;
    if (first) {
      if (type !== "IHDR" || length !== 13) return false;
      if (readU32be(bytes, dataStart) < 1 || readU32be(bytes, dataStart + 4) < 1) return false;
      first = false;
    } else if (type === "IHDR") {
      return false;
    }
    if (type === "IEND") {
      if (!seenIdat || length !== 0 || dataEnd + 4 !== bytes.length) return false;
      sawEnd = true;
    } else if (type === "IDAT") {
      if (length < 1 || (seenIdat && !idatOpen)) return false;
      seenIdat = true;
      idatOpen = true;
    } else if (idatOpen) {
      idatOpen = false;
    }
    offset = dataEnd + 4;
  }
  return sawEnd;
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let index = 0; index < bytes.length; index += 1) {
    crc ^= bytes[index]!;
    for (let bit = 0; bit < 8; bit += 1) {
      const mask = -(crc & 1);
      crc = (crc >>> 1) ^ (0xedb88320 & mask);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function isWebpContainer(bytes: Uint8Array): boolean {
  if (bytes.length < 12 || asciiAt(bytes, 0, 4) !== "RIFF" || asciiAt(bytes, 8, 4) !== "WEBP") return false;
  if (readU32le(bytes, 4) !== bytes.length - 8) return false;
  let offset = 12;
  let image = false;
  while (offset < bytes.length) {
    if (offset + 8 > bytes.length) return false;
    const size = readU32le(bytes, offset + 4);
    const dataStart = offset + 8;
    if (size > bytes.length - dataStart) return false;
    if (webpImageChunk(asciiAt(bytes, offset, 4), bytes.subarray(dataStart, dataStart + size))) image = true;
    offset = dataStart + size;
    if (size % 2 === 1) {
      if (offset >= bytes.length) return false;
      offset += 1;
    }
  }
  return image && offset === bytes.length;
}

function webpImageChunk(type: string, payload: Uint8Array): boolean {
  if (type === "VP8 " && payload.length >= 10) {
    return payload[3] === 0x9d && payload[4] === 0x01 && payload[5] === 0x2a;
  }
  if (type === "VP8L" && payload.length >= 5) return payload[0] === 0x2f;
  return false;
}

// Checks the header, the startxref pointer, and that the pointer lands on a
// classic xref table or an xref stream. This does not prove every PDF object
// or page is valid.
function isPdfContainer(bytes: Uint8Array): boolean {
  if (!hasPdfHeader(bytes)) return false;
  const eof = lastAscii(bytes, "%%EOF", Math.max(0, bytes.length - 1024));
  if (eof < 0) return false;
  for (let index = eof + 5; index < bytes.length; index += 1) {
    if (!isPdfSpace(bytes[index]!)) return false;
  }
  const start = lastAscii(bytes, "startxref", Math.max(0, eof - 128));
  if (start < 0 || start + 9 > eof) return false;
  let index = start + 9;
  while (index < eof && isPdfSpace(bytes[index]!)) index += 1;
  if (index >= eof || !isDigit(bytes[index]!)) return false;
  let xrefAt = 0;
  let digits = 0;
  while (index < eof && isDigit(bytes[index]!)) {
    xrefAt = xrefAt * 10 + (bytes[index]! - 0x30);
    digits += 1;
    index += 1;
    if (digits > 10 || xrefAt >= bytes.length) return false;
  }
  while (index < eof && isPdfSpace(bytes[index]!)) index += 1;
  if (index !== eof) return false;
  return xrefStructureAt(bytes, xrefAt);
}

function hasPdfHeader(bytes: Uint8Array): boolean {
  const limit = Math.min(bytes.length, 1024);
  for (let index = 0; index + 8 <= limit; index += 1) {
    if (!matchAscii(bytes, index, "%PDF-")) continue;
    const major = bytes[index + 5]!;
    const minor = bytes[index + 7]!;
    if (major >= 0x30 && major <= 0x39 && bytes[index + 6] === 0x2e && minor >= 0x30 && minor <= 0x39) return true;
  }
  return false;
}

function xrefStructureAt(bytes: Uint8Array, offset: number): boolean {
  let index = offset;
  while (index < bytes.length && isPdfSpace(bytes[index]!)) index += 1;
  if (matchAscii(bytes, index, "xref") && (index + 4 === bytes.length || isPdfSpace(bytes[index + 4]!))) {
    let cursor = index + 4;
    while (cursor < bytes.length && isPdfSpace(bytes[cursor]!)) cursor += 1;
    const start = readPdfInt(bytes, cursor);
    if (!start) return false;
    cursor = start.next;
    if (cursor >= bytes.length || !isPdfSpace(bytes[cursor]!)) return false;
    while (cursor < bytes.length && isPdfSpace(bytes[cursor]!)) cursor += 1;
    const count = readPdfInt(bytes, cursor);
    return Boolean(count && count.value > 0);
  }
  const objectNumber = readPdfInt(bytes, index);
  if (!objectNumber) return false;
  let cursor = objectNumber.next;
  while (cursor < bytes.length && isPdfSpace(bytes[cursor]!)) cursor += 1;
  const generation = readPdfInt(bytes, cursor);
  if (!generation) return false;
  cursor = generation.next;
  while (cursor < bytes.length && isPdfSpace(bytes[cursor]!)) cursor += 1;
  if (!matchAscii(bytes, cursor, "obj")) return false;
  return hasXrefStreamType(bytes.subarray(cursor, Math.min(bytes.length, cursor + 2048)));
}

function hasXrefStreamType(window: Uint8Array): boolean {
  for (let index = 0; index + 10 < window.length; index += 1) {
    if (!matchAscii(window, index, "/Type")) continue;
    let cursor = index + 5;
    while (cursor < window.length && isPdfSpace(window[cursor]!)) cursor += 1;
    if (!matchAscii(window, cursor, "/XRef")) continue;
    const after = cursor + 5;
    if (after >= window.length || !isPdfNameChar(window[after]!)) return true;
  }
  return false;
}

function readPdfInt(bytes: Uint8Array, offset: number): { value: number; next: number } | null {
  if (offset >= bytes.length || !isDigit(bytes[offset]!)) return null;
  let value = 0;
  let index = offset;
  let digits = 0;
  while (index < bytes.length && isDigit(bytes[index]!)) {
    value = value * 10 + (bytes[index]! - 0x30);
    index += 1;
    digits += 1;
    if (digits > 10) return null;
  }
  return { value, next: index };
}

function readU32be(bytes: Uint8Array, offset: number): number {
  return ((bytes[offset]! << 24) | (bytes[offset + 1]! << 16) | (bytes[offset + 2]! << 8) | bytes[offset + 3]!) >>> 0;
}

function readU32le(bytes: Uint8Array, offset: number): number {
  return (bytes[offset]! | (bytes[offset + 1]! << 8) | (bytes[offset + 2]! << 16) | (bytes[offset + 3]! << 24)) >>> 0;
}

function asciiAt(bytes: Uint8Array, offset: number, length: number): string {
  let text = "";
  for (let index = 0; index < length; index += 1) text += String.fromCharCode(bytes[offset + index]!);
  return text;
}

function matchAscii(bytes: Uint8Array, offset: number, text: string): boolean {
  if (offset < 0 || offset + text.length > bytes.length) return false;
  for (let index = 0; index < text.length; index += 1) {
    if (bytes[offset + index] !== text.charCodeAt(index)) return false;
  }
  return true;
}

function lastAscii(bytes: Uint8Array, text: string, from: number): number {
  for (let index = bytes.length - text.length; index >= Math.max(0, from); index -= 1) {
    if (matchAscii(bytes, index, text)) return index;
  }
  return -1;
}

function isPdfSpace(value: number): boolean {
  return value === 0 || value === 9 || value === 10 || value === 12 || value === 13 || value === 32;
}

function isPdfNameChar(value: number): boolean {
  return (value >= 0x30 && value <= 0x39) || (value >= 0x41 && value <= 0x5a) || (value >= 0x61 && value <= 0x7a);
}

function isDigit(value: number): boolean {
  return value >= 0x30 && value <= 0x39;
}
