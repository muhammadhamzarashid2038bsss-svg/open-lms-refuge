import { createHash } from "crypto";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { afterAll, describe, expect, it } from "vitest";
import { loadActor } from "../lib/auth/load-actor";
import { prismaSubmissionDb } from "../lib/data/submission-db";
import { downloadSubmission } from "../lib/data/submissions";
import { loadSectionGradebook } from "../lib/data/assignments";
import { listLearnerHomework } from "../lib/data/learner-homework";
import { prisma } from "../lib/db";
import { assertConnectedTestDatabase } from "../lib/test-db/connect";
import {
  closeWorkingDatabase,
  LOCAL_DB_NAME,
  LOCAL_DB_VERSION,
  localRequest,
  openWorkingDatabase,
  runLocalTransaction,
} from "../lib/device/local-db";
import { listQueuedFiles, queueHomeworkFile, removeQueuedHomeworkFile, updateQueuedFile, type FileOwner } from "../lib/device/file-queue";
import { sendPendingSubmissions, type FileUploader } from "../lib/device/file-upload";
import { sha256Hex } from "../lib/device/sha256";
import { PHOTO_TARGET_BYTES, prepareStoredFile, type ImageCodec } from "../lib/lms/photo-prepare";
import { browserImageCodec, codecOrUnavailable } from "../lib/device/browser-image";
import { MAX_DECODED_PIXELS, MAX_SUBMISSION_BYTES, sniffSubmissionMime } from "../lib/storage/file-rules";
import {
  headerOnlyWebpBytes,
  jpegWithCommentBytes,
  losslessWebpBytes,
  lossyWebpBytes,
  minimalJpegBytes,
  minimalPdfBytes,
  minimalPngBytes,
  pngWithTextBytes,
} from "./support/homework-bytes";
import { registerOfflinePhone } from "../lib/data/sync-attendance";

globalThis.IDBKeyRange = IDBKeyRange;

const owner: FileOwner = {
  centerId: "00000000-0000-4000-8000-0000000000c1",
  userId: "00000000-0000-4000-8000-0000000000a1",
  learnerId: "00000000-0000-4000-8000-0000000000b1",
};
const assignmentId = "00000000-0000-4000-8000-000000000011";
const sectionId = "00000000-0000-4000-8000-000000000012";

const granted = {
  persist: async () => true,
  estimate: async () => ({ quota: 5_000_000, usage: 1000 }),
};
const denied = {
  persist: async () => false,
  estimate: async () => ({ quota: 5_000_000, usage: 1000 }),
};
const full = {
  persist: async () => true,
  estimate: async () => ({ quota: 2000, usage: 1900 }),
};
const blind = { persist: async () => true };

function jpeg(size = 32): Uint8Array {
  const bytes = new Uint8Array(size);
  bytes[0] = 0xff;
  bytes[1] = 0xd8;
  bytes[2] = 0xff;
  bytes[size - 2] = 0xff;
  bytes[size - 1] = 0xd9;
  return bytes;
}

function codec(encoded: Uint8Array | null, seen: { mime: string }[] = []): ImageCodec {
  return {
    async decode() {
      return { hasAlpha: false };
    },
    async encode(options) {
      seen.push({ mime: options.mime });
      return encoded;
    },
  };
}

function openVersion(factory: IDBFactory, version: number, upgrade?: (db: IDBDatabase) => void): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(LOCAL_DB_NAME, version);
    request.onupgradeneeded = () => upgrade?.(request.result);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

describe("file database upgrade", () => {
  it("opens version 3 from version 2 without dropping saved rows", async () => {
    const factory = new IDBFactory();
    const old = await openVersion(factory, 2, (db) => {
      db.createObjectStore("events", { keyPath: "clientEventId" });
      db.createObjectStore("recordMutations", { keyPath: "clientMutationId" });
      db.createObjectStore("meta", { keyPath: "key" });
    });
    await new Promise<void>((resolve, reject) => {
      const tx = old.transaction(["events", "recordMutations", "meta"], "readwrite");
      tx.objectStore("events").put({ clientEventId: "keep-attendance", centerId: "center-a", mark: "present" });
      tx.objectStore("recordMutations").put({ clientMutationId: "keep-grade", entityType: "GRADE_ENTRY", points: "14.00" });
      tx.objectStore("meta").put({
        key: "migration",
        schemaVersion: 1,
        importStatus: "verified",
        legacyPresence: "missing",
        legacyFingerprint: null,
        itemCount: 0,
        releaseCount: 0,
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    old.close();
    const opened = await openWorkingDatabase(factory);
    expect(opened.ok).toBe(true);
    if (!opened.ok) return;
    expect(opened.db.version).toBe(LOCAL_DB_VERSION);
    expect(LOCAL_DB_VERSION).toBe(4);
    expect([...opened.db.objectStoreNames]).toEqual(expect.arrayContaining(["events", "recordMutations", "meta", "fileQueue"]));
    const indexes = await runLocalTransaction(opened.db, ["fileQueue", "events", "recordMutations", "meta"], "readonly", async (tx) => {
      const event = await localRequest(tx.objectStore("events").get("keep-attendance"));
      const grade = await localRequest(tx.objectStore("recordMutations").get("keep-grade"));
      const meta = await localRequest(tx.objectStore("meta").get("migration"));
      return {
        event,
        grade,
        meta,
        fileIndexes: [...tx.objectStore("fileQueue").indexNames],
      };
    });
    expect(indexes.event).toMatchObject({ mark: "present" });
    expect(indexes.grade).toMatchObject({ points: "14.00" });
    expect(indexes.meta).toMatchObject({ importStatus: "verified" });
    expect(indexes.fileIndexes.sort()).toEqual(["byAssignment", "byOwner"]);
    closeWorkingDatabase(opened.db);
  });
});

describe("photo preparation", () => {
  it("keeps an allowed small file, refuses other types, and does not compress a PDF", async () => {
    const calls: { mime: string }[] = [];
    const small = await prepareStoredFile({ filename: "sheet.jpg", bytes: minimalJpegBytes() }, codec(null, calls));
    expect(small.ok && small.mimeType).toBe("image/jpeg");
    expect(calls).toHaveLength(0);
    const pdf = minimalPdfBytes();
    const kept = await prepareStoredFile({ filename: "work.pdf", bytes: pdf }, codec(minimalJpegBytes(), calls));
    expect(kept.ok && kept.bytes).toEqual(pdf);
    expect(calls).toHaveLength(0);
    const svg = await prepareStoredFile({ filename: "x.svg", bytes: new TextEncoder().encode("<svg></svg>") }, codec(jpeg()));
    expect(svg.ok).toBe(false);
    const html = await prepareStoredFile({ filename: "x.html", bytes: new TextEncoder().encode("<html></html>") }, codec(jpeg()));
    expect(html.ok).toBe(false);
    const exe = await prepareStoredFile({ filename: "x.exe", bytes: Uint8Array.from([0x4d, 0x5a, 0, 0]) }, codec(jpeg()));
    expect(exe.ok).toBe(false);
    const zip = await prepareStoredFile({ filename: "x.zip", bytes: Uint8Array.from([0x50, 0x4b, 0x03, 0x04, 0, 0]) }, codec(jpeg()));
    expect(zip.ok).toBe(false);
    let webpDecodes = 0;
    const webpKept = await prepareStoredFile(
      { filename: "scan.webp", bytes: await lossyWebpBytes() },
      {
        async decode() {
          webpDecodes += 1;
          return { hasAlpha: false, width: 1, height: 1 };
        },
        async encode() {
          throw new Error("a small WebP is not recompressed");
        },
      },
    );
    expect(webpKept.ok && webpKept.mimeType).toBe("image/webp");
    expect(webpDecodes).toBe(1);
    const losslessKept = await prepareStoredFile(
      { filename: "scan.webp", bytes: await losslessWebpBytes() },
      {
        async decode() {
          return { hasAlpha: false, width: 1, height: 1 };
        },
        async encode() {
          throw new Error("a small WebP is not recompressed");
        },
      },
    );
    expect(losslessKept.ok && losslessKept.mimeType).toBe("image/webp");
    expect(calls).toHaveLength(0);
  });

  it("does not queue a WebP the phone cannot decode, and still queues a decodable one", async () => {
    const factory = new IDBFactory();
    const header = await prepareStoredFile({ filename: "scan.webp", bytes: headerOnlyWebpBytes() }, {
      async decode() {
        return null;
      },
      async encode() {
        throw new Error("a rejected WebP is not encoded");
      },
    });
    expect(header.ok).toBe(false);
    if (!header.ok) expect(header.message).toBe("This file appears incomplete or invalid. It was not stored.");
    const unavailable = await prepareStoredFile({ filename: "scan.webp", bytes: await lossyWebpBytes() }, codecOrUnavailable());
    expect(unavailable.ok).toBe(false);
    const tooManyPixels = await prepareStoredFile({ filename: "scan.webp", bytes: await lossyWebpBytes() }, {
      async decode() {
        return { hasAlpha: false, width: 4000, height: 4001 };
      },
      async encode() {
        return null;
      },
    });
    expect(tooManyPixels.ok).toBe(false);
    expect(4000 * 4000).toBe(MAX_DECODED_PIXELS);
    const atLimit = await prepareStoredFile({ filename: "scan.webp", bytes: await losslessWebpBytes() }, {
      async decode() {
        return { hasAlpha: false, width: 4000, height: 4000 };
      },
      async encode() {
        throw new Error("a small WebP is not encoded");
      },
    });
    expect(atLimit.ok).toBe(true);
    const before = await listQueuedFiles(factory, owner);
    expect(before.ok && before.files).toHaveLength(0);
    const valid = await prepareStoredFile({ filename: "scan.webp", bytes: await lossyWebpBytes() }, {
      async decode() {
        return { hasAlpha: false, width: 1, height: 1 };
      },
      async encode() {
        throw new Error("a small WebP is not encoded");
      },
    });
    expect(valid.ok).toBe(true);
    if (!valid.ok) return;
    const saved = await queueHomeworkFile(
      factory,
      owner,
      {
        assignmentId,
        sectionId,
        displayFilename: "scan.webp",
        mimeType: valid.mimeType,
        checksumSha256: createHash("sha256").update(valid.bytes).digest("hex"),
        bytes: valid.bytes,
      },
      granted,
    );
    expect(saved.ok).toBe(true);
    const listed = await listQueuedFiles(factory, owner);
    expect(listed.ok && listed.files).toHaveLength(1);
  });

  it("closes an image bitmap when the picture is too large or the canvas fails", async () => {
    const previousDocument = globalThis.document;
    const previousBitmap = globalThis.createImageBitmap;
    try {
      let closed = 0;
      globalThis.document = {
        createElement() {
          throw new Error("a picture over the pixel limit is not drawn");
        },
      } as unknown as Document;
      globalThis.createImageBitmap = (async () => ({
        width: 4000,
        height: 4001,
        close() {
          closed += 1;
        },
      })) as typeof createImageBitmap;
      const huge = browserImageCodec();
      expect(huge).not.toBeNull();
      expect(await huge?.decode(await lossyWebpBytes(), "image/webp")).toBeNull();
      expect(closed).toBe(1);

      closed = 0;
      globalThis.document = {
        createElement() {
          return {
            width: 0,
            height: 0,
            getContext() {
              throw new Error("canvas failed");
            },
          };
        },
      } as unknown as Document;
      globalThis.createImageBitmap = (async () => ({
        width: 1,
        height: 1,
        close() {
          closed += 1;
        },
      })) as typeof createImageBitmap;
      const broken = browserImageCodec();
      await expect(broken?.decode(await lossyWebpBytes(), "image/webp")).rejects.toThrow("canvas failed");
      expect(closed).toBe(1);
    } finally {
      globalThis.document = previousDocument;
      globalThis.createImageBitmap = previousBitmap;
    }
  });

  it("shrinks a large photo in the same format and refuses a result over 1 MB", async () => {
    const seen: { mime: string }[] = [];
    const source = jpegWithCommentBytes(PHOTO_TARGET_BYTES + 20);
    const smaller = minimalJpegBytes();
    const prepared = await prepareStoredFile({ filename: "board.jpg", bytes: source }, codec(smaller, seen));
    expect(prepared.ok).toBe(true);
    if (!prepared.ok) return;
    expect(prepared.mimeType).toBe("image/jpeg");
    expect(prepared.bytes.byteLength).toBe(smaller.byteLength);
    expect(seen.every((call) => call.mime === "image/jpeg")).toBe(true);
    expect(sniffSubmissionMime(prepared.bytes)).toBe("image/jpeg");
    const hash = await sha256Hex(prepared.bytes);
    expect(hash).toBe(createHash("sha256").update(prepared.bytes).digest("hex"));
    const pngSeen: { mime: string }[] = [];
    const pngSource = pngWithTextBytes(PHOTO_TARGET_BYTES + 10);
    const pngResult = await prepareStoredFile(
      { filename: "scan.png", bytes: pngSource },
      {
        async decode() {
          return { hasAlpha: true };
        },
        async encode(options) {
          pngSeen.push({ mime: options.mime });
          return minimalPngBytes();
        },
      },
    );
    expect(pngResult.ok && pngResult.mimeType).toBe("image/png");
    expect(pngSeen.every((call) => call.mime === "image/png")).toBe(true);
    const tooBig = jpeg(MAX_SUBMISSION_BYTES + 10);
    const refused = await prepareStoredFile({ filename: "huge.jpg", bytes: tooBig }, codec(jpeg(MAX_SUBMISSION_BYTES + 5)));
    expect(refused.ok).toBe(false);
    const changed = await prepareStoredFile({ filename: "bad.jpg", bytes: source }, codec(new Uint8Array([0x25, 0x50, 0x44, 0x46])));
    expect(changed.ok).toBe(true);
    if (!changed.ok) return;
    expect(changed.mimeType).toBe("image/jpeg");
    expect(sniffSubmissionMime(changed.bytes)).toBe("image/jpeg");
    const readable = jpegWithCommentBytes(PHOTO_TARGET_BYTES + 80);
    const keptLarge = await prepareStoredFile({ filename: "writing.jpg", bytes: source }, codec(readable));
    expect(keptLarge.ok).toBe(true);
    if (!keptLarge.ok) return;
    expect(keptLarge.note).toContain("500 KB");
    expect(keptLarge.bytes.byteLength).toBeLessThanOrEqual(MAX_SUBMISSION_BYTES);
  });

  it("explains when the phone cannot shrink a readable photo that is still under 1 MB", async () => {
    const source = jpegWithCommentBytes(PHOTO_TARGET_BYTES + 30);
    const prepared = await prepareStoredFile(
      { filename: "writing.jpg", bytes: source },
      {
        async decode() {
          return null;
        },
        async encode() {
          throw new Error("no canvas");
        },
      },
    );
    expect(prepared.ok).toBe(true);
    if (!prepared.ok) return;
    expect(prepared.note).toContain("could not shrink");
    expect(prepared.bytes).toEqual(source);
  });

  it("does not queue a malformed file, and still queues a valid one", async () => {
    const factory = new IDBFactory();
    const malformed = [
      Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]),
      Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      headerOnlyWebpBytes().map((byte, index) => (index === 4 ? 1 : byte)),
      new TextEncoder().encode("%PDF-1.4\n"),
    ];
    for (const bytes of malformed) {
      const prepared = await prepareStoredFile({ filename: "sheet.jpg", bytes }, codec(null));
      expect(prepared.ok).toBe(false);
      if (!prepared.ok) expect(prepared.message).toBe("This file appears incomplete or invalid. It was not stored.");
    }
    const brokenWebp = await prepareStoredFile({ filename: "scan.webp", bytes: Uint8Array.from([1, 2, 3, 4]) }, codec(null));
    expect(brokenWebp.ok).toBe(false);
    if (!brokenWebp.ok) expect(brokenWebp.message).toBe("This file appears incomplete or invalid. It was not stored.");
    const notes = await prepareStoredFile({ filename: "notes.txt", bytes: Uint8Array.from([1, 2, 3, 4]) }, codec(null));
    expect(notes.ok).toBe(false);
    if (!notes.ok) expect(notes.message).toBe("This file type is not allowed. Use a JPEG, PNG, WebP, or PDF.");
    const before = await listQueuedFiles(factory, owner);
    expect(before.ok && before.files).toHaveLength(0);
    const valid = await prepareStoredFile({ filename: "sheet.jpg", bytes: minimalJpegBytes() }, codec(null));
    expect(valid.ok).toBe(true);
    if (!valid.ok) return;
    const saved = await queueHomeworkFile(
      factory,
      owner,
      {
        assignmentId,
        sectionId,
        displayFilename: "sheet.jpg",
        mimeType: valid.mimeType,
        checksumSha256: createHash("sha256").update(valid.bytes).digest("hex"),
        bytes: valid.bytes,
      },
      granted,
    );
    expect(saved.ok).toBe(true);
    const listed = await listQueuedFiles(factory, owner);
    expect(listed.ok && listed.files).toHaveLength(1);
  });
});

describe("homework file queue", () => {
  it("keeps a file for this account and hides it from another account", async () => {
    const factory = new IDBFactory();
    const saved = await queueHomeworkFile(
      factory,
      owner,
      { assignmentId, sectionId, displayFilename: "secret.jpg", mimeType: "image/jpeg", checksumSha256: createHash("sha256").update(jpeg()).digest("hex"), bytes: jpeg() },
      granted,
    );
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    expect(saved.message).toBe("This file is on this phone, waiting to send.");
    expect(saved.file.clientSubmissionId.startsWith("file-")).toBe(true);
    expect(saved.file.displayFilename).toBe("secret.jpg");
    expect(saved.file.blob?.size).toBe(jpeg().byteLength);
    const listed = await listQueuedFiles(factory, owner);
    expect(listed.ok && listed.files).toHaveLength(1);
    const other = await listQueuedFiles(factory, { ...owner, userId: "00000000-0000-4000-8000-0000000000a2" });
    expect(other.ok && other.files).toEqual([]);
    const again = await openWorkingDatabase(factory);
    expect(again.ok).toBe(true);
    if (!again.ok) return;
    closeWorkingDatabase(again.db);
    const reread = await listQueuedFiles(factory, owner);
    expect(reread.ok && reread.files[0]?.clientSubmissionId).toBe(saved.file.clientSubmissionId);
  });

  it("warns when the browser has not promised to keep the file, and refuses an unmeasured or full phone", async () => {
    const warned = await queueHomeworkFile(
      new IDBFactory(),
      owner,
      { assignmentId, sectionId, displayFilename: "a.jpg", mimeType: "image/jpeg", checksumSha256: "ab".repeat(32), bytes: jpeg() },
      denied,
    );
    expect(warned.ok).toBe(true);
    if (!warned.ok) return;
    expect(warned.message).toContain("did not promise to keep it");
    expect(warned.message.toLowerCase()).not.toContain("permanent");
    const packed = await queueHomeworkFile(
      new IDBFactory(),
      owner,
      { assignmentId, sectionId, displayFilename: "a.jpg", mimeType: "image/jpeg", checksumSha256: "ab".repeat(32), bytes: jpeg() },
      full,
    );
    expect(packed.ok).toBe(false);
    const unknown = await queueHomeworkFile(
      new IDBFactory(),
      owner,
      { assignmentId, sectionId, displayFilename: "a.jpg", mimeType: "image/jpeg", checksumSha256: "ab".repeat(32), bytes: jpeg() },
      blind,
    );
    expect(unknown.ok).toBe(false);
  });

  it("does not save or show a file while the phone is locked for someone else", async () => {
    const factory = new IDBFactory();
    const opened = await openWorkingDatabase(factory);
    if (!opened.ok) throw new Error("db");
    await runLocalTransaction(opened.db, ["deviceLock"], "readwrite", async (tx) => {
      await localRequest(tx.objectStore("deviceLock").put({ key: "current", lock: { userId: "other-user", centerId: owner.centerId } }));
    });
    closeWorkingDatabase(opened.db);
    const saved = await queueHomeworkFile(
      factory,
      owner,
      { assignmentId, sectionId, displayFilename: "a.jpg", mimeType: "image/jpeg", checksumSha256: "cd".repeat(32), bytes: jpeg() },
      granted,
    );
    expect(saved.ok).toBe(false);
    const listed = await listQueuedFiles(factory, owner);
    expect(listed.ok && listed.files).toEqual([]);
  });

  it("reuses the upload id for the same file and mints a new id for a different file", async () => {
    const factory = new IDBFactory();
    const bytes = jpeg();
    const checksum = createHash("sha256").update(bytes).digest("hex");
    const first = await queueHomeworkFile(factory, owner, { assignmentId, sectionId, displayFilename: "a.jpg", mimeType: "image/jpeg", checksumSha256: checksum, bytes }, granted);
    const second = await queueHomeworkFile(factory, owner, { assignmentId, sectionId, displayFilename: "a.jpg", mimeType: "image/jpeg", checksumSha256: checksum, bytes }, granted);
    expect(first.ok && second.ok && first.ok && second.ok && first.file.clientSubmissionId).toBe(second.ok ? second.file.clientSubmissionId : "");
    const otherBytes = jpeg(40);
    const third = await queueHomeworkFile(
      factory,
      owner,
      { assignmentId, sectionId, displayFilename: "b.jpg", mimeType: "image/jpeg", checksumSha256: createHash("sha256").update(otherBytes).digest("hex"), bytes: otherBytes },
      granted,
    );
    expect(third.ok).toBe(true);
    if (!first.ok || !third.ok) return;
    expect(third.file.clientSubmissionId).not.toBe(first.file.clientSubmissionId);
    const listed = await listQueuedFiles(factory, owner);
    expect(listed.ok && listed.files).toHaveLength(1);
  });
});

describe("homework upload", () => {
  function uploader(handler: (url: string, init?: RequestInit) => Response | Promise<Response>, putOk = true): { uploader: FileUploader; calls: string[]; puts: number } {
    const calls: string[] = [];
    let puts = 0;
    const transport = {
      calls,
      get puts() {
        return puts;
      },
      uploader: {
        online: () => true,
        async fetch(url: string, init?: RequestInit) {
          calls.push(`${init?.method ?? "GET"} ${url}`);
          return handler(url, init);
        },
        async put(_url: string, _blob: Blob, _type: string, onProgress: (loaded: number, total: number) => void) {
          puts += 1;
          onProgress(40, 100);
          onProgress(100, 100);
          return { ok: putOk, status: putOk ? 200 : 403 };
        },
      },
    };
    return transport;
  }

  async function queued(factory: IDBFactory) {
    const bytes = jpeg();
    const checksumSha256 = createHash("sha256").update(bytes).digest("hex");
    const saved = await queueHomeworkFile(
      factory,
      owner,
      { assignmentId, sectionId, displayFilename: "sheet.jpg", mimeType: "image/jpeg", checksumSha256, bytes },
      granted,
    );
    if (!saved.ok) throw new Error(saved.message);
    return saved.file;
  }

  it("uploads through the submission routes and drops the local file only after confirmation", async () => {
    const factory = new IDBFactory();
    const file = await queued(factory);
    let finalized = false;
    const transport = uploader(async (url, init) => {
      if (url === "/api/submissions") {
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        expect(body.filename).toBeUndefined();
        expect(body.clientSubmissionId).toBe(file.clientSubmissionId);
        return Response.json({ submissionId: "00000000-0000-4000-8000-000000000099", uploadUrl: "https://storage.test/put/1", acknowledged: false, uploadState: "UPLOADING" });
      }
      finalized = true;
      return Response.json({ acknowledged: true, uploadState: "STORED", submissionId: "00000000-0000-4000-8000-000000000099" });
    });
    const sent = await sendPendingSubmissions(factory, owner, transport.uploader);
    expect(sent.ok).toBe(true);
    expect(finalized).toBe(true);
    expect(sent.progress.map((item) => item.loaded)).toEqual([40, 100]);
    expect(transport.calls.some((call) => call.includes("/api/sync"))).toBe(false);
    const left = await listQueuedFiles(factory, owner);
    expect(left.ok && left.files[0]?.status).toBe("submitted");
    expect(left.ok && left.files[0]?.blob).toBeNull();
  });

  it("keeps the file when the upload or the confirmation fails, then recovers", async () => {
    const factory = new IDBFactory();
    const file = await queued(factory);
    const interrupted = uploader(() => Response.json({ submissionId: "00000000-0000-4000-8000-000000000099", uploadUrl: "https://storage.test/put/1" }), false);
    const first = await sendPendingSubmissions(factory, owner, interrupted.uploader);
    expect(first.ok).toBe(false);
    const kept = await listQueuedFiles(factory, owner);
    expect(kept.ok && kept.files[0]?.blob?.size).toBe(file.byteSize);
    const mismatch = uploader(async (url) => {
      if (url === "/api/submissions") return Response.json({ submissionId: "00000000-0000-4000-8000-000000000099", uploadUrl: "https://storage.test/put/2", acknowledged: false });
      return Response.json({ acknowledged: false, code: "CHECKSUM_MISMATCH", error: "The file does not match the checksum from this phone." }, { status: 409 });
    });
    expect((await sendPendingSubmissions(factory, owner, mismatch.uploader)).ok).toBe(false);
    expect((await listQueuedFiles(factory, owner)).ok).toBe(true);
    const still = await listQueuedFiles(factory, owner);
    expect(still.ok && still.files[0]?.blob).not.toBeNull();
    const offline = await sendPendingSubmissions(factory, owner, { ...mismatch.uploader, online: () => false });
    expect(offline.message).toContain("offline");
    const recovered = uploader(async (url, init) => {
      const body = url === "/api/submissions" ? JSON.parse(String(init?.body)) as { clientSubmissionId?: string } : null;
      if (body) expect(body.clientSubmissionId).toBe(file.clientSubmissionId);
      if (url === "/api/submissions") return Response.json({ acknowledged: true, uploadState: "STORED", submissionId: "00000000-0000-4000-8000-000000000099" });
      return Response.json({ acknowledged: false }, { status: 503 });
    });
    expect((await sendPendingSubmissions(factory, owner, recovered.uploader)).ok).toBe(true);
    const done = await listQueuedFiles(factory, owner);
    expect(done.ok && done.files[0]?.blob).toBeNull();
    expect(recovered.puts).toBe(0);
  });

  it("does not send another account's file or call the grade sync route when storage is down", async () => {
    const factory = new IDBFactory();
    await queued(factory);
    const calls: string[] = [];
    const stranger = await sendPendingSubmissions(factory, { ...owner, userId: "00000000-0000-4000-8000-0000000000a9" }, {
      online: () => true,
      fetch: async (url) => {
        calls.push(url);
        return Response.json({ error: "no" }, { status: 500 });
      },
      put: async () => ({ ok: true, status: 200 }),
    });
    expect(stranger.ok).toBe(true);
    expect(calls).toEqual([]);
    const down = await sendPendingSubmissions(factory, owner, {
      online: () => true,
      fetch: async (url) => {
        calls.push(url);
        return Response.json({ acknowledged: false, code: "STORAGE_UNAVAILABLE", error: "File storage is not available right now." }, { status: 503 });
      },
      put: async () => ({ ok: true, status: 200 }),
    });
    expect(down.ok).toBe(false);
    expect(calls.every((url) => url.startsWith("/api/submissions"))).toBe(true);
    expect((await listQueuedFiles(factory, owner)).ok && (await listQueuedFiles(factory, owner)).ok).toBe(true);
    const rows = await listQueuedFiles(factory, owner);
    expect(rows.ok && rows.files[0]?.blob).not.toBeNull();
  });

  it("ignores a second send while the first upload is still running", async () => {
    const factory = new IDBFactory();
    await queued(factory);
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let posts = 0;
    const uploader: FileUploader = {
      online: () => true,
      fetch: async () => {
        posts += 1;
        await gate;
        return Response.json({ submissionId: "00000000-0000-4000-8000-000000000099", uploadUrl: "https://storage.test/put/1" });
      },
      put: async (_url, _blob, _type, onProgress) => {
        onProgress(100, 100);
        return { ok: true, status: 200 };
      },
    };
    const first = sendPendingSubmissions(factory, owner, uploader);
    for (let attempt = 0; attempt < 20 && posts < 1; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    const second = await sendPendingSubmissions(factory, owner, uploader);
    expect(second.message).toContain("already being sent");
    expect(posts).toBe(1);
    release();
    await first;
  });

  it("keeps the file when confirmation cannot be reached, then accepts a later confirmation", async () => {
    const factory = new IDBFactory();
    const file = await queued(factory);
    let finalizeAttempts = 0;
    const transport = uploader(async (url) => {
      if (url === "/api/submissions") {
        return Response.json({ submissionId: "00000000-0000-4000-8000-000000000099", uploadUrl: "https://storage.test/put/1", acknowledged: false });
      }
      finalizeAttempts += 1;
      if (finalizeAttempts === 1) throw new Error("network");
      return Response.json({ acknowledged: true, uploadState: "STORED", submissionId: "00000000-0000-4000-8000-000000000099" });
    });
    const first = await sendPendingSubmissions(factory, owner, transport.uploader);
    expect(first.ok).toBe(false);
    const waiting = await listQueuedFiles(factory, owner);
    expect(waiting.ok && waiting.files[0]?.status).toBe("awaiting_confirmation");
    expect(waiting.ok && waiting.files[0]?.blob?.size).toBe(file.byteSize);
    const second = await sendPendingSubmissions(factory, owner, transport.uploader);
    expect(second.ok).toBe(true);
    const done = await listQueuedFiles(factory, owner);
    expect(done.ok && done.files[0]?.blob).toBeNull();
    expect(done.ok && done.files[0]?.status).toBe("submitted");
    expect(transport.puts).toBe(1);
  });

  it("deletes one unsent file and its bytes without uploading it or touching another task", async () => {
    const factory = new IDBFactory();
    const otherAssignmentId = "00000000-0000-4000-8000-000000000013";
    const first = await queued(factory);
    await updateQueuedFile(factory, owner, first.clientSubmissionId, { status: "submitted", blob: null });
    const replacementBytes = jpeg(48);
    const replacement = await queueHomeworkFile(
      factory,
      owner,
      {
        assignmentId,
        sectionId,
        displayFilename: "waiting.jpg",
        mimeType: "image/jpeg",
        checksumSha256: createHash("sha256").update(replacementBytes).digest("hex"),
        bytes: replacementBytes,
      },
      granted,
    );
    expect(replacement.ok).toBe(true);
    if (!replacement.ok) return;
    const otherBytes = jpeg(40);
    const other = await queueHomeworkFile(
      factory,
      owner,
      {
        assignmentId: otherAssignmentId,
        sectionId,
        displayFilename: "other.jpg",
        mimeType: "image/jpeg",
        checksumSha256: createHash("sha256").update(otherBytes).digest("hex"),
        bytes: otherBytes,
      },
      granted,
    );
    expect(other.ok).toBe(true);
    if (!other.ok) return;
    const blocked = await removeQueuedHomeworkFile(factory, owner, first.clientSubmissionId);
    expect(blocked.ok).toBe(false);
    expect(await updateQueuedFile(factory, owner, replacement.file.clientSubmissionId, { status: "uploading" })).toBe(true);
    const busy = await removeQueuedHomeworkFile(factory, owner, replacement.file.clientSubmissionId);
    expect(busy.ok).toBe(false);
    if (busy.ok) return;
    expect(busy.message).toBe("This file is already being sent.");
    expect(await updateQueuedFile(factory, owner, replacement.file.clientSubmissionId, { status: "queued" })).toBe(true);
    const removed = await removeQueuedHomeworkFile(factory, owner, replacement.file.clientSubmissionId);
    expect(removed.ok).toBe(true);
    const opened = await openWorkingDatabase(factory);
    expect(opened.ok).toBe(true);
    if (!opened.ok) return;
    const row = await runLocalTransaction(opened.db, ["fileQueue"], "readonly", async (tx) =>
      localRequest(tx.objectStore("fileQueue").get(replacement.file.clientSubmissionId)),
    );
    closeWorkingDatabase(opened.db);
    expect(row).toBeUndefined();
    const listed = await listQueuedFiles(factory, owner);
    expect(listed.ok).toBe(true);
    if (!listed.ok) return;
    expect(listed.files.map((file) => file.clientSubmissionId).sort()).toEqual([first.clientSubmissionId, other.file.clientSubmissionId].sort());
    expect(listed.files.find((file) => file.clientSubmissionId === first.clientSubmissionId)?.status).toBe("submitted");
    expect(listed.files.find((file) => file.clientSubmissionId === other.file.clientSubmissionId)?.blob?.size).toBe(otherBytes.byteLength);
    const posted: string[] = [];
    const sent = await sendPendingSubmissions(factory, owner, {
      online: () => true,
      fetch: async (_url, init) => {
        const body = JSON.parse(String(init?.body)) as { clientSubmissionId?: string };
        if (body.clientSubmissionId) posted.push(body.clientSubmissionId);
        return Response.json({ acknowledged: true, uploadState: "STORED", submissionId: "00000000-0000-4000-8000-000000000099" });
      },
      put: async () => ({ ok: true, status: 200 }),
    });
    expect(sent.ok).toBe(true);
    expect(posted).toEqual([other.file.clientSubmissionId]);
    expect(posted).not.toContain(replacement.file.clientSubmissionId);
    expect(posted).not.toContain(first.clientSubmissionId);
  });
});

describe("learner homework and gradebook files", () => {
  const gradeViewsSince = new Date();
  afterAll(async () => {
    try {
      await assertConnectedTestDatabase();
      const users = await prisma.user.findMany({
        where: { email: { in: ["teacher.one@demo.invalid", "director@demo.invalid"] } },
        select: { id: true },
      });
      const ids = users.map((user) => user.id);
      if (ids.length === 0) return;
      await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT set_config('app.allow_demo_reset', 'on', true)`;
        await tx.auditLog.deleteMany({
          where: {
            action: "VIEW",
            entityType: "GRADE_ENTRY",
            actorId: { in: ids },
            at: { gte: gradeViewsSince },
            metadata: { equals: { source: "online" } },
          },
        });
      });
    } finally {
      await prisma.$disconnect();
    }
  });

  it("shows the learner only Digital and Both homework, and the teacher the stored file state", async () => {
    const now = new Date("2026-11-10T01:00:00.000Z");
    const learner = await prisma.learnerProfile.findFirstOrThrow({
      where: { learnerCode: "LNR-0001", center: { code: "DEMO" } },
      select: { userId: true },
    });
    const actor = await loadActor(learner.userId, now);
    if (!actor) throw new Error("missing learner");
    const homework = await listLearnerHomework(actor);
    expect(homework?.some((item) => item.title === "Demo photo homework" && item.kind === "DIGITAL")).toBe(true);
    expect(homework?.some((item) => item.title === "Demo paper homework 1")).toBe(false);
    expect(homework?.every((item) => item.kind === "DIGITAL" || item.kind === "BOTH")).toBe(true);
    const teacher = await loadActor((await prisma.user.findFirstOrThrow({ where: { email: "teacher.one@demo.invalid" }, select: { id: true } })).id, now);
    expect(teacher && (await listLearnerHomework(teacher))).toBeNull();
    const afternoon = await loadActor(
      (await prisma.learnerProfile.findFirstOrThrow({ where: { learnerCode: "LNR-0016", center: { code: "DEMO" } }, select: { userId: true } })).userId,
      now,
    );
    const afternoonWork = afternoon ? await listLearnerHomework(afternoon) : [];
    expect(afternoonWork?.some((item) => item.sectionName === "Morning Group")).toBe(false);
    if (!teacher) return;
    const book = await loadSectionGradebook(teacher, (await prisma.section.findFirstOrThrow({ where: { name: "Morning Group", course: { center: { code: "DEMO" } } }, select: { id: true } })).id);
    expect(book?.files.some((file) => file.status === "submitted" && file.submissionId)).toBe(true);
    const stored = book?.files.find((file) => file.status === "submitted" && file.submissionId);
    if (!stored?.submissionId) return;
    const otherTeacher = await loadActor((await prisma.user.findFirstOrThrow({ where: { email: "teacher.two@demo.invalid" }, select: { id: true } })).id, now);
    const otherLearner = await loadActor(
      (await prisma.learnerProfile.findFirstOrThrow({ where: { learnerCode: "LNR-0016", center: { code: "DEMO" } }, select: { userId: true } })).userId,
      now,
    );
    const bundle = { db: prismaSubmissionDb(prisma), storage: null, now, registerDevice: registerOfflinePhone };
    expect((await downloadSubmission(otherTeacher, stored.submissionId, bundle)).status).toBe(404);
    expect((await downloadSubmission(otherLearner, stored.submissionId, bundle)).status).toBe(404);
    const allowed = await downloadSubmission(teacher, stored.submissionId, bundle);
    expect(allowed.status).toBe(503);
    expect(JSON.stringify(allowed.body)).not.toContain("http");
  });
});
