import { SpatialHash } from './hash';
import { limit, setMag, steer, v2, wrap, wrapDelta } from './vec';

export type Edges = 'wrap' | 'bounce';
export type PointerMode = 'off' | 'attract' | 'repel';

export interface Params {
  count: number;
  /** px/s */
  maxSpeed: number;
  /** px/s² — cap on each steering term */
  maxForce: number;
  /** neighbours inside this radius count for alignment and cohesion (px) */
  perception: number;
  /** neighbours inside this radius push away (px) */
  separationRadius: number;
  separation: number;
  alignment: number;
  cohesion: number;
  /** random heading jitter, 0..1 */
  wander: number;
  edges: Edges;
  /** boid length in px, for drawing */
  size: number;
}

export interface Obstacle {
  x: number;
  y: number;
  r: number;
}

export interface Predator {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface PointerState {
  mode: PointerMode;
  active: boolean;
  x: number;
  y: number;
  radius: number;
}

export const DEFAULT_PARAMS: Params = {
  count: 1200,
  maxSpeed: 170,
  maxForce: 260,
  perception: 48,
  separationRadius: 18,
  separation: 1.6,
  alignment: 1.0,
  cohesion: 0.8,
  wander: 0.1,
  edges: 'wrap',
  size: 7,
};

const MIN_SPEED_RATIO = 0.4;
/**
 * Each boid listens to at most this many neighbours. Real starlings track
 * roughly seven (Ballerini et al., PNAS 2008); the cap also keeps dense clumps
 * from turning the step quadratic.
 */
export const MAX_NEIGHBOURS = 20;

// The 8 cells around a cell, clockwise from the top-left.
const RING_X = [-1, 0, 1, 1, 1, 0, -1, -1];
const RING_Y = [-1, -1, -1, 0, 1, 1, 1, 0];
const EDGE_MARGIN = 60;
const FLEE_RADIUS = 130;
const PREDATOR_SIGHT = 240;

/** Deterministic PRNG so tests and resets are repeatable. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Flock {
  params: Params;
  width: number;
  height: number;
  n = 0;
  px = new Float32Array(0);
  py = new Float32Array(0);
  vx = new Float32Array(0);
  vy = new Float32Array(0);
  private ax = new Float32Array(0);
  private ay = new Float32Array(0);
  /** neighbour count from the last step, for shading */
  crowd = new Uint8Array(0);
  predators: Predator[] = [];
  obstacles: Obstacle[] = [];
  pointer: PointerState = { mode: 'off', active: false, x: 0, y: 0, radius: 140 };
  readonly hash = new SpatialHash();
  private rand: () => number;
  private tmp = v2();
  private visited = new Int32Array(9);

  constructor(width: number, height: number, params: Partial<Params> = {}, seed = 1) {
    this.width = width;
    this.height = height;
    this.params = { ...DEFAULT_PARAMS, ...params };
    this.rand = mulberry32(seed);
    this.setCount(this.params.count);
  }

  /** Grow or shrink the flock, keeping existing boids where they are. */
  setCount(count: number): void {
    count = Math.max(0, Math.floor(count));
    if (count > this.px.length) {
      const grow = (a: Float32Array) => {
        const b = new Float32Array(Math.max(count, a.length * 2));
        b.set(a);
        return b;
      };
      this.px = grow(this.px);
      this.py = grow(this.py);
      this.vx = grow(this.vx);
      this.vy = grow(this.vy);
      this.ax = new Float32Array(this.px.length);
      this.ay = new Float32Array(this.px.length);
      const crowd = new Uint8Array(this.px.length);
      crowd.set(this.crowd);
      this.crowd = crowd;
    }
    for (let i = this.n; i < count; i++) this.spawn(i);
    this.n = count;
    this.params.count = count;
  }

  /** Scatter every boid again. */
  reset(seed?: number): void {
    if (seed !== undefined) this.rand = mulberry32(seed);
    for (let i = 0; i < this.n; i++) this.spawn(i);
  }

  private spawn(i: number): void {
    const r = this.rand;
    this.px[i] = r() * this.width;
    this.py[i] = r() * this.height;
    const a = r() * Math.PI * 2;
    const s = this.params.maxSpeed * (0.5 + 0.5 * r());
    this.vx[i] = Math.cos(a) * s;
    this.vy[i] = Math.sin(a) * s;
  }

  /** Place a boid exactly (tests, and the rule diagrams). */
  set(i: number, x: number, y: number, vx: number, vy: number): void {
    this.px[i] = x;
    this.py[i] = y;
    this.vx[i] = vx;
    this.vy[i] = vy;
  }

  resize(width: number, height: number): void {
    const sx = width / this.width;
    const sy = height / this.height;
    for (let i = 0; i < this.n; i++) {
      this.px[i] = Math.min(width - 0.01, this.px[i] * sx);
      this.py[i] = Math.min(height - 0.01, this.py[i] * sy);
    }
    for (const p of this.predators) {
      p.x *= sx;
      p.y *= sy;
    }
    for (const o of this.obstacles) {
      o.x *= sx;
      o.y *= sy;
    }
    this.width = width;
    this.height = height;
  }

  /** Advance the simulation by dt seconds. */
  step(dt: number): void {
    const p = this.params;
    const { n, px, py, vx, vy, ax, ay, crowd, width: W, height: H, tmp } = this;
    const isWrap = p.edges === 'wrap';
    const perc = p.perception;
    const perc2 = perc * perc;
    const sepR2 = p.separationRadius * p.separationRadius;
    const { maxSpeed, maxForce } = p;

    this.hash.build(px, py, n, W, H, perc);
    const { cols, rows, start, items } = this.hash;
    const { cellW, cellH } = this.hash;
    const smallGrid = cols < 3 || rows < 3;
    const visited = this.visited;
    let nVisited = 0;
    const halfW = W / 2;
    const halfH = H / 2;

    for (let i = 0; i < n; i++) {
      const xi = px[i];
      const yi = py[i];
      const vxi = vx[i];
      const vyi = vy[i];
      let count = 0;
      let alX = 0,
        alY = 0; // sum of neighbour velocities
      let coX = 0,
        coY = 0; // sum of offsets to neighbours
      let seX = 0,
        seY = 0; // sum of inverse-distance pushes

      const cx = Math.min(cols - 1, Math.max(0, Math.floor(xi / cellW)));
      const cy = Math.min(rows - 1, Math.max(0, Math.floor(yi / cellH)));

      // Own cell first, then the 8 around it starting from a rotating offset,
      // so the neighbour cap never favours one side of the flock.
      const rot = i % 8;
      nVisited = 0;
      for (let o = 0; o < 9 && count < MAX_NEIGHBOURS; o++) {
        const ring = o === 0 ? -1 : (o - 1 + rot) % 8;
        let gx = cx,
          gy = cy;
        if (ring >= 0) {
          gx += RING_X[ring];
          gy += RING_Y[ring];
          if (isWrap) {
            if (gx < 0) gx += cols;
            else if (gx >= cols) gx -= cols;
            if (gy < 0) gy += rows;
            else if (gy >= rows) gy -= rows;
          } else if (gx < 0 || gy < 0 || gx >= cols || gy >= rows) {
            continue;
          }
        }
        const c = gy * cols + gx;
        // On grids narrower than 3 cells, wrapped offsets can land on a cell
        // already scanned; never count the same neighbour twice.
        if (smallGrid) {
          let dup = false;
          for (let v = 0; v < nVisited; v++) if (visited[v] === c) dup = true;
          if (dup) continue;
          visited[nVisited++] = c;
        }
        for (let k = start[c], end = start[c + 1]; k < end; k++) {
          const j = items[k];
          if (j === i) continue;
          let dx = px[j] - xi;
          let dy = py[j] - yi;
          if (isWrap) {
            if (dx > halfW) dx -= W;
            else if (dx < -halfW) dx += W;
            if (dy > halfH) dy -= H;
            else if (dy < -halfH) dy += H;
          }
          const d2 = dx * dx + dy * dy;
          if (d2 >= perc2) continue;
          count++;
          alX += vx[j];
          alY += vy[j];
          coX += dx;
          coY += dy;
          if (d2 < sepR2) {
            // Push away, harder the closer they are (1/d falloff).
            const inv = d2 > 1e-6 ? 1 / d2 : 1e6;
            seX -= dx * inv;
            seY -= dy * inv;
          }
          if (count >= MAX_NEIGHBOURS) break;
        }
      }

      let fx = 0;
      let fy = 0;
      if (count > 0) {
        steer(tmp, alX, alY, vxi, vyi, maxSpeed, maxForce);
        fx += tmp.x * p.alignment;
        fy += tmp.y * p.alignment;
        steer(tmp, coX, coY, vxi, vyi, maxSpeed, maxForce);
        fx += tmp.x * p.cohesion;
        fy += tmp.y * p.cohesion;
        if (seX !== 0 || seY !== 0) {
          steer(tmp, seX, seY, vxi, vyi, maxSpeed, maxForce);
          fx += tmp.x * p.separation;
          fy += tmp.y * p.separation;
        }
      }
      crowd[i] = count > 255 ? 255 : count;

      // Predators: flee, and it overrides the social rules.
      for (const pr of this.predators) {
        const dx = isWrap ? wrapDelta(pr.x, xi, W) : xi - pr.x;
        const dy = isWrap ? wrapDelta(pr.y, yi, H) : yi - pr.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < FLEE_RADIUS * FLEE_RADIUS) {
          steer(tmp, dx, dy, vxi, vyi, maxSpeed * 1.4, maxForce * 3);
          const k = 1 - Math.sqrt(d2) / FLEE_RADIUS;
          fx += tmp.x * (1 + 2 * k);
          fy += tmp.y * (1 + 2 * k);
        }
      }

      // Obstacles: steer round anything within a margin of its edge.
      for (const o of this.obstacles) {
        const dx = xi - o.x;
        const dy = yi - o.y;
        const d = Math.hypot(dx, dy);
        const reach = o.r + 40;
        if (d < reach) {
          const k = (reach - d) / 40;
          steer(tmp, dx, dy, vxi, vyi, maxSpeed, maxForce * 4);
          fx += tmp.x * Math.min(3, 1 + k);
          fy += tmp.y * Math.min(3, 1 + k);
        }
      }

      // Pointer: attract or repel while held.
      const ptr = this.pointer;
      if (ptr.active && ptr.mode !== 'off') {
        const dx = isWrap ? wrapDelta(xi, ptr.x, W) : ptr.x - xi;
        const dy = isWrap ? wrapDelta(yi, ptr.y, H) : ptr.y - yi;
        const d2 = dx * dx + dy * dy;
        if (d2 < ptr.radius * ptr.radius) {
          const sign = ptr.mode === 'attract' ? 1 : -1;
          steer(tmp, dx * sign, dy * sign, vxi, vyi, maxSpeed, maxForce * 2);
          fx += tmp.x * 1.5;
          fy += tmp.y * 1.5;
        }
      }

      // Soft walls in bounce mode.
      if (!isWrap) {
        if (xi < EDGE_MARGIN) fx += maxForce * (1 - xi / EDGE_MARGIN) * 2;
        else if (xi > W - EDGE_MARGIN) fx -= maxForce * (1 - (W - xi) / EDGE_MARGIN) * 2;
        if (yi < EDGE_MARGIN) fy += maxForce * (1 - yi / EDGE_MARGIN) * 2;
        else if (yi > H - EDGE_MARGIN) fy -= maxForce * (1 - (H - yi) / EDGE_MARGIN) * 2;
      }

      if (p.wander > 0) {
        const a = this.rand() * Math.PI * 2;
        fx += Math.cos(a) * maxForce * p.wander;
        fy += Math.sin(a) * maxForce * p.wander;
      }

      ax[i] = fx;
      ay[i] = fy;
    }

    // Integrate after every force is known, so update order doesn't matter.
    const minSpeed = maxSpeed * MIN_SPEED_RATIO;
    for (let i = 0; i < n; i++) {
      let nvx = vx[i] + ax[i] * dt;
      let nvy = vy[i] + ay[i] * dt;
      const s = Math.sqrt(nvx * nvx + nvy * nvy);
      if (s > maxSpeed) {
        nvx *= maxSpeed / s;
        nvy *= maxSpeed / s;
      } else if (s < minSpeed) {
        if (s === 0) {
          nvx = minSpeed;
        } else {
          nvx *= minSpeed / s;
          nvy *= minSpeed / s;
        }
      }
      vx[i] = nvx;
      vy[i] = nvy;
      let x = px[i] + nvx * dt;
      let y = py[i] + nvy * dt;
      if (isWrap) {
        x = wrap(x, W);
        y = wrap(y, H);
      } else {
        if (x < 0) {
          x = -x;
          vx[i] = Math.abs(nvx);
        } else if (x >= W) {
          x = 2 * W - x - 0.01;
          vx[i] = -Math.abs(nvx);
        }
        if (y < 0) {
          y = -y;
          vy[i] = Math.abs(nvy);
        } else if (y >= H) {
          y = 2 * H - y - 0.01;
          vy[i] = -Math.abs(nvy);
        }
        x = Math.min(W - 0.01, Math.max(0, x));
        y = Math.min(H - 0.01, Math.max(0, y));
      }
      // Never let a boid sit inside an obstacle.
      for (const o of this.obstacles) {
        const dx = x - o.x;
        const dy = y - o.y;
        const d2o = dx * dx + dy * dy;
        if (d2o < o.r * o.r) {
          const d = Math.sqrt(d2o);
          const k = d === 0 ? 1 : o.r / d;
          x = o.x + (d === 0 ? o.r : dx * k);
          y = o.y + dy * k;
        }
      }
      px[i] = x;
      py[i] = y;
    }

    this.stepPredators(dt);
  }

  /** Predators chase the centre of whatever boids they can see, or cruise. */
  private stepPredators(dt: number): void {
    const p = this.params;
    const isWrap = p.edges === 'wrap';
    const { tmp, px, py, width: W, height: H } = this;
    const speed = p.maxSpeed * 0.85;
    for (const pr of this.predators) {
      let sx = 0,
        sy = 0,
        seen = 0;
      this.hash.query(pr.x, pr.y, PREDATOR_SIGHT, isWrap, (j) => {
        const dx = isWrap ? wrapDelta(pr.x, px[j], W) : px[j] - pr.x;
        const dy = isWrap ? wrapDelta(pr.y, py[j], H) : py[j] - pr.y;
        if (dx * dx + dy * dy < PREDATOR_SIGHT * PREDATOR_SIGHT) {
          sx += dx;
          sy += dy;
          seen++;
        }
      });
      if (seen > 0) {
        steer(tmp, sx, sy, pr.vx, pr.vy, speed, p.maxForce * 0.9);
        pr.vx += tmp.x * dt;
        pr.vy += tmp.y * dt;
      }
      for (const o of this.obstacles) {
        const dx = pr.x - o.x;
        const dy = pr.y - o.y;
        if (Math.hypot(dx, dy) < o.r + 30) {
          steer(tmp, dx, dy, pr.vx, pr.vy, speed, p.maxForce * 3);
          pr.vx += tmp.x * dt;
          pr.vy += tmp.y * dt;
        }
      }
      if (Math.hypot(pr.vx, pr.vy) < 1) setMag(tmp, 1, 0, speed);
      else setMag(tmp, pr.vx, pr.vy, speed);
      pr.vx = tmp.x;
      pr.vy = tmp.y;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      if (isWrap) {
        pr.x = wrap(pr.x, W);
        pr.y = wrap(pr.y, H);
      } else {
        if (pr.x < 0 || pr.x > W) pr.vx = -pr.vx;
        if (pr.y < 0 || pr.y > H) pr.vy = -pr.vy;
        pr.x = Math.min(W, Math.max(0, pr.x));
        pr.y = Math.min(H, Math.max(0, pr.y));
      }
    }
  }

  addPredator(x: number, y: number): void {
    const a = this.rand() * Math.PI * 2;
    this.predators.push({
      x,
      y,
      vx: Math.cos(a) * this.params.maxSpeed,
      vy: Math.sin(a) * this.params.maxSpeed,
    });
  }

  addObstacle(x: number, y: number, r = 34): void {
    this.obstacles.push({ x, y, r });
  }

  /** Remove the predator or obstacle under (x, y). Returns true if one was removed. */
  removeAt(x: number, y: number): boolean {
    const pi = this.predators.findIndex((p) => Math.hypot(p.x - x, p.y - y) < 22);
    if (pi >= 0) {
      this.predators.splice(pi, 1);
      return true;
    }
    const oi = this.obstacles.findIndex((o) => Math.hypot(o.x - x, o.y - y) < o.r + 6);
    if (oi >= 0) {
      this.obstacles.splice(oi, 1);
      return true;
    }
    return false;
  }

  /** Mean speed and the polarisation order parameter (1 = all heading the same way). */
  stats(): { speed: number; order: number } {
    let sx = 0,
      sy = 0,
      ss = 0;
    const out = v2();
    for (let i = 0; i < this.n; i++) {
      const s = Math.hypot(this.vx[i], this.vy[i]);
      ss += s;
      limit(out, this.vx[i] / (s || 1), this.vy[i] / (s || 1), 1);
      sx += out.x;
      sy += out.y;
    }
    const n = this.n || 1;
    return { speed: ss / n, order: Math.hypot(sx, sy) / n };
  }
}
