import { createFileRoute, Link } from "@tanstack/react-router";
import { ViewSwitch } from "@/components/ViewSwitch";
import { CHUNK, PACKAGE_BYTES, SECTOR_CELLS, SECTORS } from "@/lib/catalog";
import { HEX_RADIUS, latticeNodes } from "@/lib/hex4";
import { mathClaims } from "@/lib/mathproof";
import { WITNESS_PAYLOAD, chainPlan } from "@/lib/noisemap";
import { fieldFrameBytes, ladderBytes } from "@/lib/roof";
import { DENSE_BYTES, GCM_TAG, MAP_BYTES, REFUSED_BYTES, SEAL_BYTES, SEAL_HEAD } from "@/lib/seal";

export const Route = createFileRoute("/release")({ component: ReleasePage });

const CELLS = latticeNodes().length;
const CELL_MAP_BYTES = 24 + 18 * 40;
const FRAME_BYTES = fieldFrameBytes(CELLS);
const LADDER_BYTES = ladderBytes();
const FULL_TXS = Number(chainPlan(BigInt(PACKAGE_BYTES)).txs);
const LAST_PAYLOAD = PACKAGE_BYTES - 5 * WITNESS_PAYLOAD;
const CLAIMS = mathClaims();
const HELD = CLAIMS.filter((claim) => claim.ok).length;

function n(value: number): string {
  return value.toLocaleString("en-US");
}

function ReleasePage() {
  return (
    <main className="mx-auto min-h-screen max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
      <header className="border-b border-line pb-6">
        <ViewSwitch />
        <p className="mt-5 font-mono text-xs tracking-widest text-brass">WHAT IS SHIPPED</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">Release</h1>
        <p className="mt-3 max-w-2xl text-sm text-muted">
          NMP3 is one hex cell used as an address, and a package inside {n(PACKAGE_BYTES)} bytes. A file is stored only
          when the gzip fits.
        </p>
        <p className="mt-3 max-w-2xl text-sm text-muted">
          {HELD} of {CLAIMS.length} math identities hold. The live seal card is on{" "}
          <Link to="/poc" className="font-semibold text-brass">
            Proofs
          </Link>
          .
        </p>
        <p className="mt-3 max-w-2xl text-sm text-muted">
          The source of this release is public on{" "}
          <Link to="/open" className="font-semibold text-brass">
            Open
          </Link>
          . The license is MIT.
        </p>
      </header>

      <section className="mt-6 grid gap-3">
        <article className="rounded-card border border-line bg-surface px-4 py-3">
          <h2 className="font-semibold">Lattice</h2>
          <p className="mt-1 text-sm text-muted">
            Radius {HEX_RADIUS}. One sheet is {SECTOR_CELLS} cells. Three sheets are {CELLS} cells. The cell is the chain
            u = −1, 0, 1. The step is +1. The drawing pitch is 23. The slice is u = 0. Field keeps the block.
          </p>
        </article>

        <article className="rounded-card border border-line bg-surface px-4 py-3">
          <h2 className="font-semibold">Rust and assembly</h2>
          <p className="mt-1 text-sm text-muted">
            The machine is <span className="font-mono">chain/sim/space.s</span>, called from{" "}
            <span className="font-mono">chain/sim/src/lib.rs</span>. The page fetches{" "}
            <span className="font-mono">space.wasm</span>. <span className="font-mono">sim_chain</span> writes the plane
            point, then u = −1, 0, 1. A chain, not a stack.
          </p>
        </article>

        <article className="rounded-card border border-line bg-surface px-4 py-3">
          <h2 className="font-semibold">Catalog writer</h2>
          <p className="mt-1 text-sm text-muted">
            <span className="font-mono">writeCatalog</span> stores an NMPK file: an 84-byte header, an 8-byte record for
            each chunk, the gzip body, then PAR1 and PAR2. Chunks are at most {n(CHUNK)} bytes. Chunk n uses sector n mod{" "}
            {SECTORS}. The pad is {SECTOR_CELLS} bytes. PAR1 rebuilds one missing chunk. PAR1 and PAR2 rebuild two. A
            gzip that does not fit in {n(PACKAGE_BYTES)} bytes is refused.
          </p>
        </article>

        <article className="rounded-card border border-line bg-surface px-4 py-3">
          <h2 className="font-semibold">Witness split</h2>
          <p className="mt-1 text-sm text-muted">
            One standard spend holds {n(WITNESS_PAYLOAD)} bytes. That size was accepted on regtest. The next byte was
            rejected. Nothing was broadcast. A package of {n(PACKAGE_BYTES)} bytes takes {FULL_TXS} witness
            transactions: 5 payloads of {n(WITNESS_PAYLOAD)} bytes and a last payload of {n(LAST_PAYLOAD)} bytes.
          </p>
        </article>

        <article className="rounded-card border border-line bg-surface px-4 py-3">
          <h2 className="font-semibold">Four buffers</h2>
          <p className="mt-1 text-sm text-muted">
            These four drawing records are not the stored file, and they are not added together.
          </p>
          <ul className="mt-2 grid gap-1 text-sm text-muted">
            <li>Cell map CEL1: {n(CELL_MAP_BYTES)} bytes. One cell, eighteen corners.</li>
            <li>Field frame FLD1: {n(FRAME_BYTES)} bytes. 16 plus 32 bytes a cell.</li>
            <li>Roof: {n(MAP_BYTES)} bytes. 28 plus 40 bytes a cell.</li>
            <li>Ladder LAD1: {n(LADDER_BYTES)} bytes. 44 plus 32 bytes a record. An address, not a stored file.</li>
          </ul>
        </article>

        <article className="rounded-card border border-line bg-surface px-4 py-3">
          <h2 className="font-semibold">Seal</h2>
          <p className="mt-1 text-sm text-muted">
            <span className="font-mono">src/lib/seal.ts</span> writes a file that is larger than the roof. The path is
            gzip, then AES-256-GCM, then the NMPK catalog. The head is {SEAL_HEAD} bytes. The tag is {GCM_TAG} bytes.
            PBKDF2 is SHA-256, 1,000 iterations, a 16-byte salt, and a 12-byte IV.
          </p>
          <p className="mt-2 text-sm text-muted">
            The roof is {n(MAP_BYTES)} bytes. The repeated sample is {n(SEAL_BYTES)} bytes. The dense sample is{" "}
            {n(DENSE_BYTES)} bytes. A random {n(REFUSED_BYTES)}-byte file is refused. The live run is the card “Bigger
            than the map” on{" "}
            <Link to="/poc" className="font-semibold text-brass">
              Proofs
            </Link>
            .
          </p>
        </article>
      </section>

      <section className="mt-6 rounded-card border border-line bg-surface px-4 py-3">
        <h2 className="font-semibold">What was not built</h2>
        <ul className="mt-2 grid gap-1 text-sm text-muted">
          <li>An uncompressed model inside one witness spend.</li>
          <li>A code that restores every missing chunk, including the largest one. A third missing chunk is not determined.</li>
          <li>The decryption program stuffed into the measured witness. The reader is this software.</li>
          <li>200 GB, or 600 MB, or 1 GB, recovered from 2 MB of noise.</li>
          <li>Splitting one bit into a superposition.</li>
          <li>Packets with states that think or talk to each other.</li>
          <li>A FitGirl-style “200 GB in 60 MB” result inside this package. The writer still refuses a gzip that does not fit.</li>
        </ul>
      </section>
    </main>
  );
}
