// Server-only WebP check. The shared file rules stay free of native code so the
// learner page does not download Sharp. A WebP header can name a picture that
// has no pixels, so this reads the pixels and then discards them.

import "server-only";
import sharp from "sharp";
import { MAX_DECODED_PIXELS, MAX_SUBMISSION_BYTES } from "./file-rules";

export async function webpPixelsDecode(bytes: Uint8Array): Promise<boolean> {
  if (bytes.byteLength < 1 || bytes.byteLength > MAX_SUBMISSION_BYTES) return false;
  try {
    const { info } = await sharp(bytes, {
      failOn: "warning",
      limitInputPixels: MAX_DECODED_PIXELS,
      sequentialRead: true,
      unlimited: false,
      pages: 1,
    })
      .timeout({ seconds: 5 })
      .raw()
      .toBuffer({ resolveWithObject: true });
    const pixels = info.width * info.height;
    return info.width >= 1 && info.height >= 1 && pixels <= MAX_DECODED_PIXELS;
  } catch {
    return false;
  }
}
