import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// noisemap.ts imports `@/lib/...`. Node's test runner does not read tsconfig paths,
// so resolve those specifiers to files under src/ before loading the module.
const srcRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

function resolveSrcSpecifier(specifier: string): string | undefined {
  const base = join(srcRoot, specifier.slice(2));
  const candidates = [base, `${base}.ts`, `${base}.tsx`, `${base}.js`, join(base, "index.ts")];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return pathToFileURL(candidate).href;
  }
  return undefined;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const url = resolveSrcSpecifier(specifier);
      if (url) return { url, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});

const { HEART_BYTES, WITNESS_PAYLOAD, chainPlan, joinWitness, witnessPieces } =
  await import("./noisemap.ts");

const LAST_PAYLOAD = HEART_BYTES - 5 * WITNESS_PAYLOAD;

function patterned(length: number): Uint8Array {
  const out = new Uint8Array(length);
  for (let i = 0; i < length; i += 1) out[i] = (i * 31 + 17) & 0xff;
  return out;
}

function assertBytesEqual(actual: Uint8Array, expected: Uint8Array): void {
  assert.equal(actual.length, expected.length);
  assert.equal(Buffer.compare(actual, expected), 0);
}

function assertRoundTrip(file: Uint8Array): Uint8Array[] {
  const pieces = witnessPieces(file);
  const joined = joinWitness(pieces);
  assertBytesEqual(joined, file);
  return pieces;
}

describe("HEART_BYTES and WITNESS_PAYLOAD", () => {
  it("sets HEART_BYTES to 2 MiB", () => {
    assert.equal(HEART_BYTES, 2_097_152);
    assert.equal(HEART_BYTES, 2 * 1024 * 1024);
  });

  it("sets WITNESS_PAYLOAD to the measured 397,333-byte spend", () => {
    assert.equal(WITNESS_PAYLOAD, 397_333);
  });

  it("leaves a 110,487-byte last payload after five full witness pieces", () => {
    assert.equal(5 * WITNESS_PAYLOAD, 1_986_665);
    assert.equal(LAST_PAYLOAD, 110_487);
    assert.equal(5 * WITNESS_PAYLOAD + LAST_PAYLOAD, HEART_BYTES);
  });
});

describe("chainPlan", () => {
  it("returns 0 transactions for an empty size", () => {
    assert.equal(chainPlan(0n).txs, 0n);
  });

  it("rejects a negative size", () => {
    assert.throws(() => chainPlan(-1n), /Size is negative/);
  });

  it("counts one transaction through the payload boundary and two past it", () => {
    assert.equal(chainPlan(1n).txs, 1n);
    assert.equal(chainPlan(BigInt(WITNESS_PAYLOAD)).txs, 1n);
    assert.equal(chainPlan(BigInt(WITNESS_PAYLOAD + 1)).txs, 2n);
  });

  it("counts 6 transactions for a full 2 MiB heart", () => {
    assert.equal(chainPlan(BigInt(HEART_BYTES)).txs, 6n);
  });
});

describe("witnessPieces", () => {
  it("returns no pieces for an empty buffer", () => {
    assert.deepEqual(witnessPieces(new Uint8Array()), []);
  });

  it("keeps a buffer at or under one payload as a single piece", () => {
    for (const length of [1, 2, 100, WITNESS_PAYLOAD - 1, WITNESS_PAYLOAD]) {
      const file = patterned(length);
      const pieces = witnessPieces(file);
      assert.equal(pieces.length, 1);
      assert.equal(pieces[0]!.length, length);
      assertBytesEqual(pieces[0]!, file);
    }
  });

  it("splits 397,334 bytes into one full payload and a 1-byte remainder", () => {
    const file = patterned(WITNESS_PAYLOAD + 1);
    const pieces = witnessPieces(file);
    assert.equal(pieces.length, 2);
    assert.equal(pieces[0]!.length, WITNESS_PAYLOAD);
    assert.equal(pieces[1]!.length, 1);
    assert.equal(pieces[0]![0], file[0]);
    assert.equal(pieces[0]![WITNESS_PAYLOAD - 1], file[WITNESS_PAYLOAD - 1]);
    assert.equal(pieces[1]![0], file[WITNESS_PAYLOAD]);
  });

  it("splits an exact two-payload buffer into two full pieces", () => {
    const file = patterned(WITNESS_PAYLOAD * 2);
    const pieces = witnessPieces(file);
    assert.equal(pieces.length, 2);
    assert.equal(pieces[0]!.length, WITNESS_PAYLOAD);
    assert.equal(pieces[1]!.length, WITNESS_PAYLOAD);
  });

  it("splits a 2,097,152-byte buffer into 6 payloads", () => {
    const file = patterned(HEART_BYTES);
    const pieces = witnessPieces(file);
    assert.equal(pieces.length, 6);
    for (let i = 0; i < 5; i += 1) {
      assert.equal(pieces[i]!.length, WITNESS_PAYLOAD);
      assert.equal(pieces[i]![0], file[i * WITNESS_PAYLOAD]);
      assert.equal(pieces[i]![WITNESS_PAYLOAD - 1], file[(i + 1) * WITNESS_PAYLOAD - 1]);
    }
    assert.equal(pieces[5]!.length, 110_487);
    assert.equal(pieces[5]![0], file[5 * WITNESS_PAYLOAD]);
    assert.equal(pieces[5]![110_486], file[HEART_BYTES - 1]);
    const total = pieces.reduce((sum, piece) => sum + piece.length, 0);
    assert.equal(total, HEART_BYTES);
  });
});

describe("joinWitness", () => {
  it("returns an empty buffer when there are no pieces", () => {
    const joined = joinWitness([]);
    assert.equal(joined.length, 0);
  });

  it("copies a single payload unchanged", () => {
    const piece = patterned(WITNESS_PAYLOAD);
    const joined = joinWitness([piece]);
    assertBytesEqual(joined, piece);
    piece[0] = piece[0]! ^ 0xff;
    assert.notEqual(joined[0], piece[0]);
  });

  it("concatenates uneven pieces that were not produced by witnessPieces", () => {
    const a = Uint8Array.of(1, 2, 3);
    const b = Uint8Array.of(4);
    const c = Uint8Array.of(5, 6);
    assertBytesEqual(joinWitness([a, b, c]), Uint8Array.of(1, 2, 3, 4, 5, 6));
  });
});

describe("witnessPieces and joinWitness round-trip", () => {
  it("reconstructs an empty buffer", () => {
    const file = new Uint8Array();
    const pieces = assertRoundTrip(file);
    assert.equal(pieces.length, 0);
  });

  it("reconstructs a single payload, including the exact 397,333-byte boundary", () => {
    for (const length of [1, WITNESS_PAYLOAD - 1, WITNESS_PAYLOAD]) {
      const pieces = assertRoundTrip(patterned(length));
      assert.equal(pieces.length, 1);
      assert.equal(pieces[0]!.length, length);
    }
  });

  it("reconstructs a 397,334-byte buffer split across the payload boundary", () => {
    const file = patterned(WITNESS_PAYLOAD + 1);
    const pieces = assertRoundTrip(file);
    assert.equal(pieces.length, 2);
    assert.equal(pieces[0]!.length, WITNESS_PAYLOAD);
    assert.equal(pieces[1]!.length, 1);
  });

  it("reconstructs the exact 2,097,152-byte heart", () => {
    const file = patterned(HEART_BYTES);
    const pieces = assertRoundTrip(file);
    assert.equal(pieces.length, 6);
    assert.deepEqual(
      pieces.map((piece) => piece.length),
      [
        WITNESS_PAYLOAD,
        WITNESS_PAYLOAD,
        WITNESS_PAYLOAD,
        WITNESS_PAYLOAD,
        WITNESS_PAYLOAD,
        110_487,
      ],
    );
  });
});
