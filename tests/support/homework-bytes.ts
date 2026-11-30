// Small structurally valid homework files for tests. Built here so the
// validator is not trusted to invent its own fixtures. PNG uses Node's zlib,
// which is already part of Node and is not a new package.

import { deflateSync } from "zlib";

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function sos(entropy: Uint8Array): Uint8Array {
  const header = Uint8Array.from([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00]);
  const out = new Uint8Array(header.length + entropy.length);
  out.set(header, 0);
  out.set(entropy, header.length);
  return out;
}

function jpegParts(sofMarker: number, scans: Uint8Array[]): Uint8Array {
  const dqt = new Uint8Array(69);
  dqt[0] = 0xff;
  dqt[1] = 0xdb;
  dqt[2] = 0x00;
  dqt[3] = 0x43;
  dqt[4] = 0x00;
  dqt.fill(1, 5);
  const sof = Uint8Array.from([0xff, sofMarker, 0x00, 0x0b, 0x08, 0x00, 0x01, 0x00, 0x01, 0x01, 0x01, 0x11, 0x00]);
  return concat([Uint8Array.from([0xff, 0xd8]), dqt, sof, ...scans, Uint8Array.from([0xff, 0xd9])]);
}

export function minimalJpegBytes(): Uint8Array {
  return jpegParts(0xc0, [sos(Uint8Array.from([0x12, 0x34]))]);
}

export function progressiveJpegBytes(): Uint8Array {
  return jpegParts(0xc2, [sos(Uint8Array.from([0x12, 0x34])), sos(Uint8Array.from([0x56, 0x78]))]);
}

export function jpegWithEntropy(entropy: Uint8Array): Uint8Array {
  return jpegParts(0xc0, [sos(entropy)]);
}

export function jpegWithCommentBytes(minLength: number): Uint8Array {
  const core = minimalJpegBytes();
  if (core.length >= minLength) return core;
  const comments: Uint8Array[] = [];
  let size = core.length;
  while (size < minLength) {
    const payload = Math.min(65533, Math.max(1, minLength - size));
    const length = payload + 2;
    const segment = new Uint8Array(2 + length);
    segment[0] = 0xff;
    segment[1] = 0xfe;
    segment[2] = (length >> 8) & 0xff;
    segment[3] = length & 0xff;
    comments.push(segment);
    size += segment.length;
  }
  const out = new Uint8Array(size);
  out.set(core.subarray(0, 2), 0);
  let offset = 2;
  for (const segment of comments) {
    out.set(segment, offset);
    offset += segment.length;
  }
  out.set(core.subarray(2), offset);
  return out;
}

export function exactJpegBytes(length: number): Uint8Array {
  const core = minimalJpegBytes();
  const extra = length - core.length;
  if (extra < 0) throw new Error("JPEG cannot be smaller than its markers.");
  const segments: Uint8Array[] = [];
  let remaining = extra;
  const maxSegment = 4 + 65533;
  while (remaining > 0) {
    let total = Math.min(remaining, maxSegment);
    if (remaining - total > 0 && remaining - total < 4) total = remaining - 4;
    if (total < 4) throw new Error("JPEG padding cannot hit this exact size.");
    const payload = total - 4;
    const segment = new Uint8Array(total);
    segment[0] = 0xff;
    segment[1] = 0xfe;
    const field = payload + 2;
    segment[2] = (field >> 8) & 0xff;
    segment[3] = field & 0xff;
    segments.push(segment);
    remaining -= total;
  }
  const out = new Uint8Array(length);
  out.set(core.subarray(0, 2), 0);
  let offset = 2;
  for (const segment of segments) {
    out.set(segment, offset);
    offset += segment.length;
  }
  out.set(core.subarray(2), offset);
  return out;
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let index = 0; index < bytes.length; index += 1) {
    crc ^= bytes[index]!;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(new TextEncoder().encode(type), 4);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

export function minimalPngBytes(): Uint8Array {
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, 1);
  view.setUint32(4, 1);
  header[8] = 8;
  const image = deflateSync(Uint8Array.from([0, 0]));
  return concat([
    Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", header),
    pngChunk("IDAT", image),
    pngChunk("IEND", new Uint8Array()),
  ]);
}

export function pngWithTextBytes(minLength: number): Uint8Array {
  const small = minimalPngBytes();
  if (small.length >= minLength) return small;
  const keyword = new TextEncoder().encode("Comment");
  const textLength = Math.max(1, minLength - small.length - 12 - keyword.length - 1);
  const data = new Uint8Array(keyword.length + 1 + textLength);
  data.set(keyword, 0);
  const text = pngChunk("tEXt", data);
  const insertAt = 33;
  const out = new Uint8Array(small.length + text.length);
  out.set(small.subarray(0, insertAt), 0);
  out.set(text, insertAt);
  out.set(small.subarray(insertAt), insertAt + text.length);
  return out;
}

export function headerOnlyWebpBytes(): Uint8Array {
  const payload = Uint8Array.from([0x30, 0x01, 0x00, 0x9d, 0x01, 0x2a, 0x01, 0x00, 0x01, 0x00]);
  const chunk = new Uint8Array(8 + payload.length);
  chunk.set(new TextEncoder().encode("VP8 "), 0);
  chunk[4] = payload.length;
  chunk.set(payload, 8);
  const riffSize = 4 + chunk.length;
  const out = new Uint8Array(8 + riffSize);
  out.set(new TextEncoder().encode("RIFF"), 0);
  out[4] = riffSize & 0xff;
  out[5] = (riffSize >> 8) & 0xff;
  out.set(new TextEncoder().encode("WEBP"), 8);
  out.set(chunk, 12);
  return out;
}

export function headerOnlyLosslessWebpBytes(): Uint8Array {
  const payload = Uint8Array.from([0x2f, 0x00, 0x00, 0x00, 0x00]);
  const padded = payload.length + (payload.length % 2);
  const chunk = new Uint8Array(8 + padded);
  chunk.set(new TextEncoder().encode("VP8L"), 0);
  chunk[4] = payload.length;
  chunk.set(payload, 8);
  const riffSize = 4 + chunk.length;
  const out = new Uint8Array(8 + riffSize);
  out.set(new TextEncoder().encode("RIFF"), 0);
  out[4] = riffSize & 0xff;
  out.set(new TextEncoder().encode("WEBP"), 8);
  out.set(chunk, 12);
  return out;
}

let cachedLossyWebp: Uint8Array | null = null;
let cachedLosslessWebp: Uint8Array | null = null;

async function encodeWebp(lossless: boolean): Promise<Uint8Array> {
  const { default: sharp } = await import("sharp");
  const encoded = await sharp({
    create: { width: 1, height: 1, channels: 3, background: { r: 20, g: 40, b: 60 } },
  })
    .webp(lossless ? { lossless: true, effort: 1 } : { quality: 40, lossless: false, effort: 1 })
    .toBuffer();
  return new Uint8Array(encoded);
}

export async function lossyWebpBytes(): Promise<Uint8Array> {
  if (!cachedLossyWebp) cachedLossyWebp = await encodeWebp(false);
  return cachedLossyWebp;
}

export async function losslessWebpBytes(): Promise<Uint8Array> {
  if (!cachedLosslessWebp) cachedLosslessWebp = await encodeWebp(true);
  return cachedLosslessWebp;
}

function pdfText(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

export function minimalPdfBytes(): Uint8Array {
  const header = "%PDF-1.4\n";
  const first = "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n";
  const second = "2 0 obj\n<< /Type /Pages /Kids [] /Count 0 >>\nendobj\n";
  const body = header + first + second;
  const xrefAt = body.length;
  const xref =
    "xref\n0 3\n" +
    "0000000000 65535 f \n" +
    `${String(header.length).padStart(10, "0")} 00000 n \n` +
    `${String(header.length + first.length).padStart(10, "0")} 00000 n \n` +
    "trailer\n<< /Size 3 /Root 1 0 R >>\n" +
    `startxref\n${xrefAt}\n%%EOF\n`;
  return pdfText(body + xref);
}

export function pdfXrefStreamBytes(): Uint8Array {
  const header = "%PDF-1.5\n";
  const object =
    "1 0 obj\n<< /Type /XRef /W [1 1 1] /Index [0 1] /Length 0 /Size 1 /Root 1 0 R >>\nstream\nendstream\nendobj\n";
  return pdfText(`${header}${object}startxref\n${header.length}\n%%EOF\n`);
}
