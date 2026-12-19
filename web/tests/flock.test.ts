import { describe, expect, it } from 'vitest';
import { Flock, MAX_NEIGHBOURS, type Params } from '../src/flock';

// Only the rule under test is switched on.
const quiet: Partial<Params> = {
  separation: 0,
  alignment: 0,
  cohesion: 0,
  wander: 0,
  maxSpeed: 100,
  maxForce: 200,
  perception: 50,
  separationRadius: 20,
  edges: 'wrap',
};

function pair(rule: Partial<Params>) {
  const f = new Flock(1000, 1000, { ...quiet, ...rule, count: 2 });
  return f;
}

describe('separation', () => {
  it('pushes two close boids apart', () => {
    const f = pair({ separation: 1 });
    f.set(0, 500, 500, 0, 50);
    f.set(1, 510, 500, 0, 50);
    const before = f.px[1] - f.px[0];
    for (let k = 0; k < 10; k++) f.step(1 / 60);
    expect(f.px[1] - f.px[0]).toBeGreaterThan(before);
  });

  it('ignores boids beyond its radius', () => {
    const f = pair({ separation: 1 });
    f.set(0, 500, 500, 0, 50);
    f.set(1, 540, 500, 0, 50); // inside perception, outside separation radius
    f.step(1 / 60);
    expect(f.vx[0]).toBeCloseTo(0, 5);
  });
});

describe('alignment', () => {
  it('turns headings toward each other', () => {
    const f = pair({ alignment: 1 });
    f.set(0, 500, 500, 100, 0);
    f.set(1, 520, 500, 0, 100);
    const dot = () => {
      const a = Math.hypot(f.vx[0], f.vy[0]);
      const b = Math.hypot(f.vx[1], f.vy[1]);
      return (f.vx[0] * f.vx[1] + f.vy[0] * f.vy[1]) / (a * b);
    };
    const before = dot();
    for (let k = 0; k < 20; k++) f.step(1 / 60);
    expect(dot()).toBeGreaterThan(before + 0.3);
  });
});

describe('cohesion', () => {
  it('steers a boid toward the centre of its neighbours', () => {
    const f = new Flock(1000, 1000, { ...quiet, cohesion: 1, count: 3 });
    // Two neighbours above-right; boid 0 heads right.
    f.set(0, 500, 500, 60, 0);
    f.set(1, 520, 480, 0, 0);
    f.set(2, 530, 485, 0, 0);
    f.step(1 / 60);
    expect(f.vy[0]).toBeLessThan(0); // y grows downward, so "up" is negative
  });

  it('sees neighbours across the wrapped edge', () => {
    const f = pair({ cohesion: 1 });
    f.set(0, 5, 500, 0, -60);
    f.set(1, 990, 500, 0, -60); // 15 px to the left, through the edge
    f.step(1 / 60);
    expect(f.vx[0]).toBeLessThan(0);
  });
});

describe('neighbour search', () => {
  it('counts each neighbour once on grids too small to have 3x3 cells', () => {
    const f = new Flock(90, 70, { ...quiet, count: 2, perception: 40 }); // 2x1 cells
    f.set(0, 10, 10, 50, 0);
    f.set(1, 30, 20, 50, 0);
    f.step(1 / 60);
    expect(f.crowd[0]).toBe(1);
    expect(f.crowd[1]).toBe(1);
  });

  it('caps how many neighbours a boid listens to', () => {
    const f = new Flock(400, 400, { ...quiet, count: 200, perception: 60 });
    for (let i = 0; i < 200; i++) f.set(i, 200 + (i % 10), 200 + Math.floor(i / 10), 50, 0);
    f.step(1 / 60);
    expect(Math.max(...f.crowd.subarray(0, 200))).toBe(MAX_NEIGHBOURS);
  });
});

describe('integration', () => {
  it('keeps speeds between the floor and maxSpeed', () => {
    const f = new Flock(800, 600, { count: 400, maxSpeed: 120 }, 3);
    for (let k = 0; k < 60; k++) f.step(1 / 60);
    for (let i = 0; i < f.n; i++) {
      const s = Math.hypot(f.vx[i], f.vy[i]);
      expect(s).toBeLessThanOrEqual(120 + 1e-3);
      expect(s).toBeGreaterThanOrEqual(120 * 0.4 - 1e-3);
    }
  });

  it('keeps every boid inside the world in both edge modes', () => {
    for (const edges of ['wrap', 'bounce'] as const) {
      const f = new Flock(300, 200, { count: 300, edges }, 9);
      for (let k = 0; k < 120; k++) f.step(1 / 30);
      for (let i = 0; i < f.n; i++) {
        expect(f.px[i]).toBeGreaterThanOrEqual(0);
        expect(f.px[i]).toBeLessThan(300);
        expect(f.py[i]).toBeGreaterThanOrEqual(0);
        expect(f.py[i]).toBeLessThan(200);
      }
    }
  });

  it('a flock becomes more ordered with the default rules', () => {
    const f = new Flock(600, 600, { count: 300 }, 5);
    const before = f.stats().order;
    for (let k = 0; k < 600; k++) f.step(1 / 60);
    expect(f.stats().order).toBeGreaterThan(before + 0.2);
  });

  it('boids flee a predator', () => {
    const f = new Flock(1000, 1000, { ...quiet, count: 1 });
    f.set(0, 500, 500, 0, 0.0001);
    f.addPredator(470, 500);
    f.predators[0].vx = 0;
    f.predators[0].vy = 0;
    for (let k = 0; k < 10; k++) f.step(1 / 60);
    expect(f.px[0]).toBeGreaterThan(500);
  });

  it('never leaves a boid inside an obstacle', () => {
    const f = new Flock(400, 400, { count: 500 }, 2);
    f.addObstacle(200, 200, 60);
    for (let k = 0; k < 30; k++) f.step(1 / 60);
    for (let i = 0; i < f.n; i++) {
      expect(Math.hypot(f.px[i] - 200, f.py[i] - 200)).toBeGreaterThanOrEqual(60 - 1e-3);
    }
  });

  it('setCount grows and shrinks without moving survivors', () => {
    const f = new Flock(400, 400, { count: 10 }, 1);
    const x0 = f.px[3];
    f.setCount(5000);
    expect(f.n).toBe(5000);
    expect(f.px[3]).toBe(x0);
    f.setCount(4);
    expect(f.n).toBe(4);
    expect(f.px[3]).toBe(x0);
  });

  it('removeAt deletes the thing under the pointer', () => {
    const f = new Flock(400, 400, { count: 0 });
    f.addObstacle(100, 100, 30);
    f.addPredator(300, 300);
    expect(f.removeAt(305, 300)).toBe(true);
    expect(f.predators).toHaveLength(0);
    expect(f.removeAt(110, 100)).toBe(true);
    expect(f.obstacles).toHaveLength(0);
    expect(f.removeAt(0, 0)).toBe(false);
  });
});
