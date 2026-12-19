import { describe, expect, it } from 'vitest';
import { SpatialHash } from '../src/hash';
import { mulberry32 } from '../src/flock';
import { wrapDelta } from '../src/vec';

function cloud(n: number, w: number, h: number, seed = 7) {
  const r = mulberry32(seed);
  const xs = new Float32Array(n);
  const ys = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    xs[i] = r() * w;
    ys[i] = r() * h;
  }
  return { xs, ys };
}

describe('SpatialHash', () => {
  it('puts every item in exactly one cell', () => {
    const { xs, ys } = cloud(500, 400, 300);
    const h = new SpatialHash();
    h.build(xs, ys, 500, 400, 300, 32);
    const seen = Array.from(h.items.subarray(0, 500)).sort((a, b) => a - b);
    expect(seen).toEqual([...Array(500).keys()]);
    expect(h.start[h.cols * h.rows]).toBe(500);
  });

  it('query finds the same neighbours as brute force', () => {
    const W = 400,
      H = 300,
      n = 800,
      r = 30;
    const { xs, ys } = cloud(n, W, H);
    const h = new SpatialHash();
    h.build(xs, ys, n, W, H, r);
    for (const wrap of [false, true]) {
      for (let i = 0; i < n; i += 37) {
        const found = new Set<number>();
        h.query(xs[i], ys[i], r, wrap, (j) => {
          const dx = wrap ? wrapDelta(xs[i], xs[j], W) : xs[j] - xs[i];
          const dy = wrap ? wrapDelta(ys[i], ys[j], H) : ys[j] - ys[i];
          if (dx * dx + dy * dy < r * r) found.add(j);
        });
        const brute = new Set<number>();
        for (let j = 0; j < n; j++) {
          const dx = wrap ? wrapDelta(xs[i], xs[j], W) : xs[j] - xs[i];
          const dy = wrap ? wrapDelta(ys[i], ys[j], H) : ys[j] - ys[i];
          if (dx * dx + dy * dy < r * r) brute.add(j);
        }
        expect(found).toEqual(brute);
      }
    }
  });

  it('visits each cell once when the grid is smaller than the query', () => {
    const xs = new Float32Array([5, 15]);
    const ys = new Float32Array([5, 5]);
    const h = new SpatialHash();
    h.build(xs, ys, 2, 20, 10, 10);
    const hits: number[] = [];
    h.query(5, 5, 100, true, (j) => hits.push(j));
    expect(hits.sort()).toEqual([0, 1]);
  });

  it('rebuilds after the population grows', () => {
    const h = new SpatialHash();
    const a = cloud(10, 100, 100);
    h.build(a.xs, a.ys, 10, 100, 100, 20);
    const b = cloud(1000, 100, 100, 3);
    h.build(b.xs, b.ys, 1000, 100, 100, 20);
    expect(h.start[h.cols * h.rows]).toBe(1000);
  });
});
