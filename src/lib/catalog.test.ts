import { registerHooks } from "node:module";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath, pathToFileURL } from "node:url";

// catalog.ts imports `@/lib/hex4`. Node's test runner does not read tsconfig paths.
const srcRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const target = join(srcRoot, specifier.slice(2));
      const withExt = target.endsWith(".ts") ? target : `${target}.ts`;
      return nextResolve(pathToFileURL(withExt).href, context);
    }
    return nextResolve(specifier, context);
  },
});

const {
  CHUNK,
  PACKAGE_BYTES,
  SECTORS,
  chunkSector,
  readCatalog,
  repairChunk,
  repairChunks,
  sectorHeight,
  writeCatalog,
} = await import("./catalog.ts");

const HEADER = 84;
const PARITY_HEADER = 8;
const LINE = new TextEncoder().encode("fn step(x: u32) -> u32 { a = a.wrapping_mul(33); }\n");

function sameBytes(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) return false;
  for (let i = 0; i < left.length; i += 1) {
    if (left[i] !== right[i]) return false;
  }
  return true;
}

function copy(data: Uint8Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(data.byteLength);
  out.set(data);
  return out;
}

function repeatBuffer(length: number): Uint8Array {
  const raw = new Uint8Array(length);
  for (let offset = 0; offset < raw.length; offset += LINE.length) {
    raw.set(LINE.subarray(0, Math.min(LINE.length, raw.length - offset)), offset);
  }
  return raw;
}

function randomBuffer(length: number): Uint8Array {
  const raw = new Uint8Array(length);
  for (let offset = 0; offset < raw.length; offset += CHUNK) {
    crypto.getRandomValues(raw.subarray(offset, Math.min(offset + CHUNK, raw.length)));
  }
  return raw;
}

async function gzip(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([copy(data)]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function sha256(data: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", copy(data)));
}

function ascii(file: Uint8Array, offset: number, length: number): string {
  return String.fromCharCode(...file.subarray(offset, offset + length));
}

function zeroChunk(file: Uint8Array, index: number): void {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  const chunks = view.getUint16(16, true);
  const body = HEADER + chunks * 8;
  const offset = view.getUint32(HEADER + index * 8, true);
  const length = view.getUint32(HEADER + index * 8 + 4, true);
  file.fill(0, body + offset, body + offset + length);
}

describe("catalog constants", () => {
  it("caps the package at 2 MiB, chunks at 64 KiB, and uses 3 sectors", () => {
    assert.equal(PACKAGE_BYTES, 2_097_152);
    assert.equal(PACKAGE_BYTES, 2 * 1024 * 1024);
    assert.equal(CHUNK, 65_536);
    assert.equal(SECTORS, 3);
  });
});

describe("chunkSector", () => {
  it("assigns chunk n to sector n mod 3", () => {
    assert.equal(chunkSector(0), 0);
    assert.equal(chunkSector(1), 1);
    assert.equal(chunkSector(2), 2);
    assert.equal(chunkSector(3), 0);
    assert.equal(chunkSector(4), 1);
    assert.equal(chunkSector(5), 2);
    for (let n = 0; n < 32; n += 1) {
      assert.equal(chunkSector(n), n % 3);
    }
  });
});

describe("sectorHeight", () => {
  it("maps sector 0 to u = 0, sector 1 to u = −1, and sector 2 to u = 1", () => {
    assert.equal(sectorHeight(0), 0);
    assert.equal(sectorHeight(1), -1);
    assert.equal(sectorHeight(2), 1);
  });

  it("repeats those heights every three sectors", () => {
    assert.equal(sectorHeight(3), 0);
    assert.equal(sectorHeight(4), -1);
    assert.equal(sectorHeight(5), 1);
    for (let n = 0; n < 12; n += 1) {
      assert.equal(sectorHeight(n), [0, -1, 1][n % 3]);
    }
  });
});

describe("writeCatalog / readCatalog", () => {
  it("round-trips a short text file", async () => {
    const raw = new TextEncoder().encode("nmp3 catalog round-trip");
    const written = await writeCatalog(raw);
    const restored = await readCatalog(written.file);
    assert.equal(sameBytes(restored, raw), true);
    assert.equal(written.info.raw, raw.length);
    assert.equal(written.info.sectors, SECTORS);
    assert.equal(written.info.packageBytes, written.file.length);
    assert.ok(written.file.length <= PACKAGE_BYTES);
  });

  it("round-trips an empty file", async () => {
    const raw = new Uint8Array(0);
    const written = await writeCatalog(raw);
    const restored = await readCatalog(written.file);
    assert.equal(restored.length, 0);
    assert.equal(written.info.raw, 0);
    assert.equal(written.info.chunks, 1);
  });

  it("round-trips a repeating file that gzips small", async () => {
    const raw = repeatBuffer(200_000);
    const written = await writeCatalog(raw);
    const restored = await readCatalog(written.file);
    assert.equal(sameBytes(restored, raw), true);
    assert.ok(written.info.zip < raw.length);
  });

  it("round-trips random bytes that span more than one chunk", async () => {
    const raw = randomBuffer(200 * 1024);
    const written = await writeCatalog(raw);
    assert.ok(written.info.chunks >= 3);
    assert.equal(written.info.zip, (await gzip(raw)).length);
    const restored = await readCatalog(written.file);
    assert.equal(sameBytes(restored, raw), true);
  });

  it("rejects a file that is not an NMPK catalog", async () => {
    await assert.rejects(() => readCatalog(new Uint8Array(HEADER)), /Not an NMPK catalog/);
    const raw = new TextEncoder().encode("magic");
    const written = await writeCatalog(raw);
    const bad = copy(written.file);
    bad[0] = 0;
    await assert.rejects(() => readCatalog(bad), /Not an NMPK catalog/);
  });

  it("rejects a flipped stored byte", async () => {
    const raw = new TextEncoder().encode("integrity");
    const written = await writeCatalog(raw);
    const bad = copy(written.file);
    const body = HEADER + written.info.chunks * 8;
    bad[body] = bad[body]! ^ 0xff;
    await assert.rejects(() => readCatalog(bad), /sha256 mismatch|incorrect header check|failed/i);
  });
});

describe("catalog header layout", () => {
  it("writes an 84-byte header with magic NMPK, version 1, radius 7, and 3 sectors", async () => {
    const raw = new TextEncoder().encode("header layout");
    const written = await writeCatalog(raw);
    const file = written.file;
    const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
    const zipped = await gzip(raw);

    assert.equal(ascii(file, 0, 4), "NMPK");
    assert.equal(file[4], 1);
    assert.equal(file[5], 7);
    assert.equal(file[6], SECTORS);
    assert.equal(file[7], 0);
    assert.equal(view.getUint32(8, true), raw.length);
    assert.equal(view.getUint32(12, true), zipped.length);
    assert.equal(view.getUint16(16, true), written.info.chunks);
    assert.equal(view.getUint16(18, true), SECTORS);
    assert.equal(HEADER, 4 + 4 + 4 + 4 + 2 + 2 + 32 + 32);
  });

  it("stores SHA-256 of the raw file at offset 20 and of the gzip at offset 52", async () => {
    const raw = repeatBuffer(4096);
    const written = await writeCatalog(raw);
    const zipped = await gzip(raw);
    const rawSha = await sha256(raw);
    const zipSha = await sha256(zipped);
    assert.equal(sameBytes(written.file.subarray(20, 52), rawSha), true);
    assert.equal(sameBytes(written.file.subarray(52, 84), zipSha), true);
  });

  it("lists each chunk as an 8-byte offset and length, then PAR1 and PAR2", async () => {
    const raw = randomBuffer(200 * 1024);
    const written = await writeCatalog(raw);
    const file = written.file;
    const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
    const chunks = written.info.chunks;
    const zip = written.info.zip;
    const body = HEADER + chunks * 8;
    let covered = 0;
    let width = 0;
    for (let c = 0; c < chunks; c += 1) {
      const offset = view.getUint32(HEADER + c * 8, true);
      const length = view.getUint32(HEADER + c * 8 + 4, true);
      assert.equal(offset, covered);
      assert.ok(length <= CHUNK);
      if (c < chunks - 1) assert.equal(length, CHUNK);
      covered += length;
      if (length > width) width = length;
    }
    assert.equal(covered, zip);
    const parAt = body + zip;
    const par2At = parAt + PARITY_HEADER + width;
    assert.equal(ascii(file, parAt, 4), "PAR1");
    assert.equal(view.getUint32(parAt + 4, true), width);
    assert.equal(ascii(file, par2At, 4), "PAR2");
    assert.equal(view.getUint32(par2At + 4, true), width);
    assert.equal(file.length, body + zip + (PARITY_HEADER + width) * 2);
    assert.equal(written.info.packageBytes, file.length);
  });
});

describe("repairChunk", () => {
  it("rebuilds one missing chunk from PAR1", async () => {
    const raw = randomBuffer(200 * 1024);
    const written = await writeCatalog(raw);
    assert.ok(written.info.chunks >= 2);
    const damaged = copy(written.file);
    zeroChunk(damaged, 0);
    await assert.rejects(() => readCatalog(damaged));
    const repaired = repairChunk(damaged, 0);
    const restored = await readCatalog(repaired);
    assert.equal(sameBytes(restored, raw), true);
    assert.equal(sameBytes(damaged, written.file), false);
  });

  it("rebuilds the last chunk when it is shorter than CHUNK", async () => {
    const raw = randomBuffer(200 * 1024);
    const written = await writeCatalog(raw);
    const last = written.info.chunks - 1;
    const damaged = copy(written.file);
    zeroChunk(damaged, last);
    const restored = await readCatalog(repairChunk(damaged, last));
    assert.equal(sameBytes(restored, raw), true);
  });

  it("does not restore the file when two chunks are missing", async () => {
    const raw = randomBuffer(200 * 1024);
    const written = await writeCatalog(raw);
    assert.ok(written.info.chunks >= 2);
    const damaged = copy(written.file);
    zeroChunk(damaged, 0);
    zeroChunk(damaged, 1);
    let detected = false;
    try {
      const back = await readCatalog(repairChunk(damaged, 0));
      detected = !sameBytes(back, raw);
    } catch {
      detected = true;
    }
    assert.equal(detected, true);
  });
});

describe("repairChunks", () => {
  it("rebuilds two missing chunks from PAR1 and PAR2 in GF(2^8)", async () => {
    const raw = randomBuffer(200 * 1024);
    const written = await writeCatalog(raw);
    assert.ok(written.info.chunks >= 3);
    const damaged = copy(written.file);
    zeroChunk(damaged, 0);
    zeroChunk(damaged, 1);
    const restored = await readCatalog(repairChunks(damaged, [0, 1]));
    assert.equal(sameBytes(restored, raw), true);
  });

  it("rebuilds any pair of missing chunks, including a short last chunk", async () => {
    const raw = randomBuffer(200 * 1024);
    const written = await writeCatalog(raw);
    const last = written.info.chunks - 1;
    for (const pair of [
      [0, 2],
      [1, last],
      [0, last],
    ] as const) {
      const damaged = copy(written.file);
      zeroChunk(damaged, pair[0]);
      zeroChunk(damaged, pair[1]);
      const restored = await readCatalog(repairChunks(damaged, [pair[0], pair[1]]));
      assert.equal(sameBytes(restored, raw), true);
    }
  });

  it("does not restore three missing chunks, and refuses a third index", async () => {
    const raw = randomBuffer(200 * 1024);
    const written = await writeCatalog(raw);
    assert.ok(written.info.chunks >= 3);
    const damaged = copy(written.file);
    zeroChunk(damaged, 0);
    zeroChunk(damaged, 1);
    zeroChunk(damaged, 2);
    let notRestored = false;
    try {
      const back = await readCatalog(repairChunks(damaged, [0, 1]));
      notRestored = !sameBytes(back, raw);
    } catch {
      notRestored = true;
    }
    assert.equal(notRestored, true);
    assert.throws(() => repairChunks(damaged, [0, 1, 2]), /Chunk index is out of range/);
  });
});

describe("package size", () => {
  it("rejects a compressed payload that exceeds PACKAGE_BYTES", async () => {
    const noise = randomBuffer(3 * 1024 * 1024);
    await assert.rejects(() => writeCatalog(noise), /does not fit in 2097152/);
  });

  it("stores a repeating file whose gzip fits", async () => {
    const raw = repeatBuffer(256 * 1024);
    const written = await writeCatalog(raw);
    assert.ok(written.file.length <= PACKAGE_BYTES);
    assert.equal(sameBytes(await readCatalog(written.file), raw), true);
  });
});
