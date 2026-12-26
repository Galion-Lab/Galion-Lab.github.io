import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  apothem,
  axial,
  bondChain,
  cellChain,
  diskCount,
  duoprismVertex,
  hexAngle,
  hexCorner,
  hexSide,
  perspectiveK,
  sheetPitch,
  spin,
} from "./geom.ts";

const EPS = 1e-12;
const SQRT3 = Math.sqrt(3);

function close(actual: number, expected: number, eps = EPS): void {
  assert.ok(
    Math.abs(actual - expected) < eps,
    `expected ${actual} to be within ${eps} of ${expected}`,
  );
}

function dist2(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

describe("hexAngle", () => {
  it("starts at the bottom vertex and steps by 60°", () => {
    close(hexAngle(0), -Math.PI / 2);
    close(hexAngle(1) - hexAngle(0), Math.PI / 3);
    close(hexAngle(6), hexAngle(0) + 2 * Math.PI);
  });
});

describe("hexCorner", () => {
  it("places vertex 0 at (0, −R) and keeps every corner on the circle", () => {
    const R = 2;
    const origin = hexCorner(0, R);
    close(origin.x, 0);
    close(origin.y, -R);
    for (let k = 0; k < 6; k += 1) {
      const corner = hexCorner(k, R);
      close(Math.hypot(corner.x, corner.y), R);
    }
  });

  it("has side length equal to the radius", () => {
    for (const R of [1, 2, 7]) {
      for (let k = 0; k < 6; k += 1) {
        const a = hexCorner(k, R);
        const b = hexCorner(k + 1, R);
        close(dist2(a.x, a.y, b.x, b.y), R);
      }
      close(hexSide(R), R);
      close(hexSide(R), 2 * R * Math.sin(Math.PI / 6));
    }
  });

  it("has apothem R √3 / 2, measured to the midpoint of a side", () => {
    const R = 4;
    const p0 = hexCorner(0, R);
    const p1 = hexCorner(1, R);
    const mid = { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 };
    close(Math.hypot(mid.x, mid.y), (R * SQRT3) / 2);
    close(apothem(R), R * Math.cos(Math.PI / 6));
    close(apothem(R), (R * SQRT3) / 2);
    close(2 * apothem(R), R * SQRT3);
  });
});

describe("axial", () => {
  it("maps (q, r) to (√3 (q + r/2), 3r/2)", () => {
    const samples: [number, number][] = [
      [0, 0],
      [1, 0],
      [0, 1],
      [2, -3],
      [-4, 5],
      [7, 7],
    ];
    for (const [q, r] of samples) {
      const point = axial(q, r);
      close(point.x, SQRT3 * (q + r / 2));
      close(point.y, (3 / 2) * r);
    }
  });

  it("puts the center at (0, 0) and neighbor (1, 0) at (√3, 0)", () => {
    const center = axial(0, 0);
    close(center.x, 0);
    close(center.y, 0);
    const neighbor = axial(1, 0);
    close(neighbor.x, SQRT3);
    close(neighbor.y, 0);
  });
});

describe("diskCount", () => {
  it("counts 3n(n+1)+1 cells, so radius 7 is 169", () => {
    assert.equal(diskCount(0), 1);
    assert.equal(diskCount(1), 7);
    assert.equal(diskCount(7), 169);
    assert.equal(diskCount(7), 3 * 7 * 8 + 1);
  });

  it("gives 507 cells on three sheets of radius 7", () => {
    assert.equal(diskCount(7) * 3, 507);
  });
});

describe("sheetPitch", () => {
  it("is 3n+2, so radius 7 has drawing gap 23", () => {
    assert.equal(sheetPitch(0), 2);
    assert.equal(sheetPitch(7), 23);
    assert.equal(sheetPitch(7), 3 * 7 + 2);
  });

  it("is the drawing gap, distinct from the chain step +1", () => {
    assert.equal(cellChain(0, 0).step, 1);
    assert.equal(sheetPitch(7), 23);
    assert.notEqual(sheetPitch(7), cellChain(0, 0).step);
  });
});

describe("cellChain", () => {
  it("keeps the plane point of (q, r) and walks u = −1, 0, 1 with step +1", () => {
    const samples: [number, number][] = [
      [0, 0],
      [1, 0],
      [3, -2],
      [-7, 4],
    ];
    for (const [q, r] of samples) {
      const chain = cellChain(q, r);
      const point = axial(q, r);
      close(chain.x, point.x);
      close(chain.y, point.y);
      assert.deepEqual(chain.u, [-1, 0, 1]);
      assert.equal(chain.step, 1);
      assert.equal(chain.u[1] - chain.u[0], 1);
      assert.equal(chain.u[2] - chain.u[1], 1);
    }
  });

  it("puts the center chain at (0, 0) and the neighbor chain at x = √3", () => {
    const center = cellChain(0, 0);
    close(center.x, 0);
    close(center.y, 0);
    const neighbor = cellChain(1, 0);
    close(neighbor.x, SQRT3);
    close(neighbor.y, 0);
    assert.equal(neighbor.step, 1);
  });
});

describe("bondChain", () => {
  const ORDER: [number, number][] = [
    [1, 0],
    [1, -1],
    [0, -1],
    [-1, 0],
    [-1, 1],
    [0, 1],
  ];

  it("lists the six neighbors in the lattice order around (q, r)", () => {
    const bond = bondChain(0, 0);
    assert.equal(bond.neighbors.length, 6);
    assert.equal(bond.vectors.length, 6);
    for (let i = 0; i < 6; i += 1) {
      assert.equal(bond.neighbors[i]!.q, ORDER[i]![0]);
      assert.equal(bond.neighbors[i]!.r, ORDER[i]![1]);
    }

    const shifted = bondChain(2, -1);
    for (let i = 0; i < 6; i += 1) {
      assert.equal(shifted.neighbors[i]!.q, 2 + ORDER[i]![0]);
      assert.equal(shifted.neighbors[i]!.r, -1 + ORDER[i]![1]);
    }
  });

  it("has each neighbor at distance √3, adjacent dot product 1.5 (60°), and sum (0, 0)", () => {
    for (const [q, r] of [
      [0, 0],
      [1, 0],
      [-3, 5],
    ] as [number, number][]) {
      const bond = bondChain(q, r);
      const origin = axial(q, r);
      let sumX = 0;
      let sumY = 0;
      for (let i = 0; i < 6; i += 1) {
        const vector = bond.vectors[i]!;
        const next = bond.vectors[(i + 1) % 6]!;
        const neighbor = bond.neighbors[i]!;
        const plane = axial(neighbor.q, neighbor.r);
        close(Math.hypot(vector.x, vector.y), SQRT3);
        close(dist2(plane.x, plane.y, origin.x, origin.y), SQRT3);
        close(vector.x, plane.x - origin.x);
        close(vector.y, plane.y - origin.y);
        close(vector.x * next.x + vector.y * next.y, 1.5);
        const cos =
          (vector.x * next.x + vector.y * next.y) /
          (Math.hypot(vector.x, vector.y) * Math.hypot(next.x, next.y));
        close(cos, 0.5);
        close(Math.acos(Math.min(1, Math.max(-1, cos))), Math.PI / 3);
        sumX += vector.x;
        sumY += vector.y;
      }
      close(bond.sum.x, 0);
      close(bond.sum.y, 0);
      close(sumX, 0);
      close(sumY, 0);
    }
  });

  it("is six plane links, not the two-link u-chain", () => {
    assert.equal(bondChain(0, 0).neighbors.length, 6);
    assert.notEqual(bondChain(0, 0).neighbors.length, 2);
    assert.equal(cellChain(0, 0).u.length, 3);
  });
});

describe("duoprismVertex", () => {
  it("places a vertex as one hexagon in XY and the other in ZW", () => {
    const vertex = duoprismVertex(1, 2, 3, 5);
    const a = hexCorner(1, 3);
    const b = hexCorner(2, 5);
    close(vertex.x, a.x);
    close(vertex.y, a.y);
    close(vertex.z, b.x);
    close(vertex.w, b.y);
  });
});

describe("spin", () => {
  it("turns in XZ and YW and keeps length in each plane", () => {
    const x = 0.8;
    const y = 0.4;
    const z = -0.3;
    const w = 0.55;
    const alpha = 0.7;
    const beta = 1.1;
    const turned = spin(x, y, z, w, alpha, beta);
    close(turned.x, x * Math.cos(alpha) - z * Math.sin(alpha));
    close(turned.z, x * Math.sin(alpha) + z * Math.cos(alpha));
    close(turned.y, y * Math.cos(beta) - w * Math.sin(beta));
    close(turned.w, y * Math.sin(beta) + w * Math.cos(beta));
    close(turned.x * turned.x + turned.z * turned.z, x * x + z * z);
    close(turned.y * turned.y + turned.w * turned.w, y * y + w * w);
  });

  it("is the identity at α = 0, β = 0", () => {
    const turned = spin(1, 2, 3, 4, 0, 0);
    close(turned.x, 1);
    close(turned.y, 2);
    close(turned.z, 3);
    close(turned.w, 4);
  });
});

describe("perspectiveK", () => {
  it("is 1 on the plane w = 0, and larger when w is nearer the camera", () => {
    close(perspectiveK(5, 0), 1);
    assert.ok(perspectiveK(5, 1.5) > 1);
    close(perspectiveK(5, 1.5), 5 / (5 - 1.5));
  });

  it("returns 1 when the divide would be by zero", () => {
    assert.equal(perspectiveK(2, 2), 1);
  });
});
