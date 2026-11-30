import { describe, expect, it } from "vitest";
import { validateSubmissionBytes } from "../lib/storage/file-rules";
import {
  jpegWithEntropy,
  minimalJpegBytes,
  minimalPdfBytes,
  minimalPngBytes,
  headerOnlyWebpBytes,
  losslessWebpBytes,
  lossyWebpBytes,
  pdfXrefStreamBytes,
  progressiveJpegBytes,
} from "./support/homework-bytes";

const PNG_SIGNATURE = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

describe("homework file structure", () => {
  it("accepts a small JPEG, PNG, WebP, and PDF", async () => {
    expect(validateSubmissionBytes(minimalJpegBytes())).toBe("image/jpeg");
    expect(validateSubmissionBytes(minimalPngBytes())).toBe("image/png");
    expect(minimalPngBytes().subarray(-4)).toEqual(Uint8Array.from([0xae, 0x42, 0x60, 0x82]));
    expect(validateSubmissionBytes(await lossyWebpBytes())).toBe("image/webp");
    expect(validateSubmissionBytes(await losslessWebpBytes())).toBe("image/webp");
    expect(validateSubmissionBytes(minimalPdfBytes())).toBe("application/pdf");
    expect(validateSubmissionBytes(pdfXrefStreamBytes())).toBe("application/pdf");
  });

  it("accepts a progressive JPEG and scan data that contains stuffed bytes and a restart marker", () => {
    expect(validateSubmissionBytes(progressiveJpegBytes())).toBe("image/jpeg");
    const stuffed = jpegWithEntropy(Uint8Array.from([0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56]));
    expect(validateSubmissionBytes(stuffed)).toBe("image/jpeg");
  });

  it("rejects a four-byte JPEG signature and a truncated JPEG segment", () => {
    expect(validateSubmissionBytes(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]))).toBeNull();
    expect(validateSubmissionBytes(Uint8Array.from([0xff, 0xd8, 0xff, 0xdb, 0x00, 0x43, 0x00, 0xff, 0xd9]))).toBeNull();
  });

  it("rejects a PNG signature without a complete file, and a PNG with a bad CRC", () => {
    expect(validateSubmissionBytes(PNG_SIGNATURE)).toBeNull();
    const badCrc = new Uint8Array(minimalPngBytes());
    badCrc[29] ^= 0xff;
    expect(validateSubmissionBytes(badCrc)).toBeNull();
  });

  it("rejects a WebP whose RIFF size does not match, and a WebP with no complete image chunk", () => {
    const mismatched = new Uint8Array(headerOnlyWebpBytes());
    mismatched[4] = 1;
    expect(validateSubmissionBytes(mismatched)).toBeNull();
    const headerOnly = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 4, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
    expect(validateSubmissionBytes(headerOnly)).toBeNull();
    const sixteen = new Uint8Array(16);
    sixteen.set(new TextEncoder().encode("RIFF"), 0);
    sixteen[4] = 8;
    sixteen.set(new TextEncoder().encode("WEBPVP8 "), 8);
    expect(validateSubmissionBytes(sixteen)).toBeNull();
    const truncated = new Uint8Array(20);
    truncated.set(new TextEncoder().encode("RIFF"), 0);
    truncated[4] = 12;
    truncated.set(new TextEncoder().encode("WEBPVP8 "), 8);
    truncated[16] = 30;
    expect(validateSubmissionBytes(truncated)).toBeNull();
  });

  it("rejects a PDF header without a trailer, and a PDF whose startxref is unusable", () => {
    expect(validateSubmissionBytes(new TextEncoder().encode("%PDF-1.4\n"))).toBeNull();
    expect(validateSubmissionBytes(new TextEncoder().encode("%PDF-1.4\nstartxref\n99999\n%%EOF\n"))).toBeNull();
    const header = "%PDF-1.4\n";
    const pointed = `${header}hello\nstartxref\n${header.length}\n%%EOF\n`;
    expect(validateSubmissionBytes(new TextEncoder().encode(pointed))).toBeNull();
  });
});
