import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/** `seal.ts` imports `@/lib/catalog`. Node's test runner does not read the tsconfig path map. */
const srcRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      let mapped = pathToFileURL(join(srcRoot, specifier.slice(2))).href;
      if (!/\.[A-Za-z0-9]+$/.test(specifier)) mapped += ".ts";
      return nextResolve(mapped, context);
    }
    return nextResolve(specifier, context);
  },
});

const {
  DENSE_BYTES,
  GCM_TAG,
  MAP_BYTES,
  REFUSED_BYTES,
  SEAL_BYTES,
  SEAL_HEAD,
  SEAL_LINE,
  SEAL_REPEATS,
  denseFile,
  proveSeal,
  readSeal,
  repeatedFile,
  sealIdentities,
  sealLine,
  writeSeal,
} = await import("./seal.ts");

const LINE_TEXT = "nmp3 cell q=0 r=0 u=-1 0 1 step +1\n";
const PACKAGE_BYTES = 2_097_152;

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false;
  return true;
}

function flipStoredByte(file: Uint8Array): Uint8Array {
  const flipped = file.slice();
  const view = new DataView(flipped.buffer, flipped.byteOffset, flipped.byteLength);
  const chunks = view.getUint16(16, true);
  const body = 84 + chunks * 8;
  flipped[body] ^= 0xff;
  return flipped;
}

describe("sealIdentities", () => {
  it("holds the map, line, file, head, tag, and package sizes", () => {
    const ids = sealIdentities();
    assert.equal(MAP_BYTES, 20_308);
    assert.equal(MAP_BYTES, 28 + 507 * 40);
    assert.equal(SEAL_LINE, 64);
    assert.equal(SEAL_REPEATS, 491_520);
    assert.equal(SEAL_BYTES, 31_457_280);
    assert.equal(SEAL_BYTES, SEAL_LINE * SEAL_REPEATS);
    assert.equal(SEAL_BYTES, MAP_BYTES * 1_549 + 188);
    assert.equal(SEAL_HEAD, 40);
    assert.equal(SEAL_HEAD, 4 + 4 + 4 + 16 + 12);
    assert.equal(GCM_TAG, 16);
    assert.equal(DENSE_BYTES, 262_144);
    assert.equal(REFUSED_BYTES, 3_145_728);
    assert.equal(ids.map, 20_308);
    assert.equal(ids.line, 64);
    assert.equal(ids.text, 35);
    assert.equal(ids.pad, 29);
    assert.equal(ids.file, 31_457_280);
    assert.equal(ids.copies, 1_549);
    assert.equal(ids.remainder, 188);
    assert.equal(ids.head, 40);
    assert.equal(ids.tag, 16);
    assert.equal(ids.dense, 262_144);
    assert.equal(ids.refused, 3_145_728);
    assert.equal(ids.packageBytes, PACKAGE_BYTES);
    assert.equal(ids.textMatches, true);
    assert.equal(ids.text + ids.pad, ids.line);
    assert.ok(ids.map < ids.dense);
    assert.ok(ids.dense < ids.packageBytes);
    assert.ok(ids.packageBytes < ids.refused);
  });
});

describe("sealLine", () => {
  it("is 35 bytes of text and 29 zero pad bytes", () => {
    const line = sealLine();
    const text = new TextEncoder().encode(LINE_TEXT);
    assert.equal(line.length, SEAL_LINE);
    assert.equal(text.length, 35);
    assert.deepEqual(line.subarray(0, text.length), text);
    assert.equal(new TextDecoder().decode(line.subarray(0, text.length)), LINE_TEXT);
    for (let i = text.length; i < line.length; i += 1) {
      assert.equal(line[i], 0, `pad byte ${i} is not zero`);
    }
    assert.equal(line.length - text.length, 29);
  });
});

describe("sample files", () => {
  it("repeats the 64-byte line across the sealed file", () => {
    const file = repeatedFile();
    const line = sealLine();
    assert.equal(file.length, SEAL_BYTES);
    assert.deepEqual(file.subarray(0, SEAL_LINE), line);
    assert.deepEqual(file.subarray(SEAL_LINE, SEAL_LINE * 2), line);
    assert.deepEqual(file.subarray(file.length - SEAL_LINE), line);
  });

  it("builds a dense sample with no repeated line", () => {
    const a = denseFile(DENSE_BYTES);
    const b = denseFile(DENSE_BYTES);
    const other = denseFile(DENSE_BYTES, 1);
    assert.equal(a.length, DENSE_BYTES);
    assert.equal(sameBytes(a, b), true);
    assert.equal(sameBytes(a, other), false);
    assert.equal(sameBytes(a.subarray(0, SEAL_LINE), a.subarray(SEAL_LINE, SEAL_LINE * 2)), false);
  });
});

describe("writeSeal and readSeal", () => {
  it("round-trips a dense sample, rejects a wrong passphrase and a flipped byte, and reseals uniquely", async () => {
    const plain = denseFile(DENSE_BYTES);
    const written = await writeSeal(plain);
    const opened = await readSeal(written.file);
    assert.equal(sameBytes(opened, plain), true);
    assert.equal(plain.length, DENSE_BYTES);
    assert.equal(written.info.raw, written.info.envelope);
    assert.equal(written.info.envelope - written.info.cipher, SEAL_HEAD);
    assert.equal(written.info.cipher - written.info.plainZip, GCM_TAG);
    assert.ok(written.info.packageBytes <= PACKAGE_BYTES);
    assert.equal(written.info.plainZip, 262_245);
    assert.equal(written.info.cipher, 262_261);
    assert.equal(written.info.envelope, 262_301);
    assert.equal(written.info.chunks, 5);
    assert.equal(written.info.packageBytes, 393_616);

    await assert.rejects(() => readSeal(written.file, "wrong-passphrase"));

    const flipped = flipStoredByte(written.file);
    await assert.rejects(() => readSeal(flipped));

    const again = await writeSeal(plain);
    assert.equal(sameBytes(await readSeal(again.file), plain), true);
    assert.equal(sameBytes(again.file, written.file), false);
  });

  it("round-trips a small sample under a custom passphrase", async () => {
    const plain = denseFile(4_096, 0x12345678);
    const passphrase = "nmp3-test-pass";
    const written = await writeSeal(plain, passphrase);
    assert.equal(sameBytes(await readSeal(written.file, passphrase), plain), true);
    await assert.rejects(() => readSeal(written.file));
    await assert.rejects(() => readSeal(written.file, "wrong-passphrase"));
  });

  it("seals the repeated file to the measured gzip, cipher, and package sizes", async () => {
    const plain = repeatedFile();
    const written = await writeSeal(plain);
    assert.equal(sameBytes(await readSeal(written.file), plain), true);
    assert.equal(written.info.plainZip, 91_615);
    assert.equal(written.info.cipher, 91_631);
    assert.equal(written.info.envelope, 91_671);
    assert.equal(written.info.chunks, 2);
    assert.equal(written.info.packageBytes, 222_907);
    assert.equal(written.info.cipher - written.info.plainZip, GCM_TAG);
    assert.equal(written.info.envelope - written.info.cipher, SEAL_HEAD);
  });
});

describe("proveSeal", () => {
  it("opens, repairs, rejects, and reseals the dense sample", async () => {
    const run = await proveSeal(denseFile(DENSE_BYTES));
    assert.equal(run.raw, DENSE_BYTES);
    assert.equal(run.plainZip, 262_245);
    assert.equal(run.cipher, 262_261);
    assert.equal(run.envelope, 262_301);
    assert.equal(run.chunks, 5);
    assert.equal(run.packageBytes, 393_616);
    assert.equal(run.match, true);
    assert.equal(run.repaired, true);
    assert.equal(run.twoRepaired, true);
    assert.equal(run.wrongKeyFails, true);
    assert.equal(run.tamperFails, true);
    assert.equal(run.reseal, true);
    assert.equal(run.tag, GCM_TAG);
    assert.equal(run.head, SEAL_HEAD);
  });
});

describe("package refusal", () => {
  it("refuses an incompressible sample whose gzip exceeds PACKAGE_BYTES", async () => {
    const plain = denseFile(REFUSED_BYTES);
    assert.equal(plain.length, 3_145_728);
    assert.ok(plain.length > PACKAGE_BYTES);
    await assert.rejects(
      () => writeSeal(plain),
      (err: unknown) => {
        assert.ok(err instanceof Error);
        assert.match(err.message, /compressed 3147750 does not fit in 2097152/);
        return true;
      },
    );
  });
});
