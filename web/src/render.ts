import type { Flock } from './flock';

export interface Palette {
  bg: string;
  boid: string;
  boidDense: string;
  accent: string;
  line: string;
  raised: string;
  faint: string;
}

export function readPalette(el: HTMLElement): Palette {
  const cs = getComputedStyle(el);
  const v = (name: string) => cs.getPropertyValue(name).trim();
  return {
    bg: v('--color-bg'),
    boid: v('--color-agent'),
    boidDense: v('--color-heading'),
    accent: v('--color-accent'),
    line: v('--color-line'),
    raised: v('--color-bg-raised'),
    faint: v('--color-faint'),
  };
}

/** Boids with at least this many neighbours are drawn a step brighter. */
const DENSE = 8;

export function draw(
  ctx: CanvasRenderingContext2D,
  flock: Flock,
  pal: Palette,
  dpr: number,
  trails: boolean,
): void {
  const W = flock.width;
  const H = flock.height;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  if (trails) {
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  } else {
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, W, H);
  }

  // Obstacles.
  for (const o of flock.obstacles) {
    ctx.beginPath();
    ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
    ctx.fillStyle = pal.raised;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = pal.line;
    ctx.stroke();
  }

  // Boids: two batched paths (sparse and dense), one fill each.
  const { n, px, py, vx, vy, crowd } = flock;
  const L = flock.params.size;
  const Wd = L * 0.42;
  for (const dense of [false, true]) {
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      if (crowd[i] >= DENSE !== dense) continue;
      const s = Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i]) || 1;
      const hx = vx[i] / s;
      const hy = vy[i] / s;
      const x = px[i];
      const y = py[i];
      // Arrowhead: nose, left wing, notch, right wing.
      ctx.moveTo(x + hx * L * 0.6, y + hy * L * 0.6);
      ctx.lineTo(x - hx * L * 0.4 - hy * Wd, y - hy * L * 0.4 + hx * Wd);
      ctx.lineTo(x - hx * L * 0.2, y - hy * L * 0.2);
      ctx.lineTo(x - hx * L * 0.4 + hy * Wd, y - hy * L * 0.4 - hx * Wd);
      ctx.closePath();
    }
    ctx.fillStyle = dense ? pal.boidDense : pal.boid;
    ctx.globalAlpha = dense ? 0.9 : 0.75;
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Predators: the one accent in the scene.
  for (const p of flock.predators) {
    const s = Math.sqrt(p.vx * p.vx + p.vy * p.vy) || 1;
    const hx = p.vx / s;
    const hy = p.vy / s;
    const P = Math.max(16, L * 2.4);
    ctx.beginPath();
    ctx.moveTo(p.x + hx * P * 0.6, p.y + hy * P * 0.6);
    ctx.lineTo(p.x - hx * P * 0.4 - hy * P * 0.4, p.y - hy * P * 0.4 + hx * P * 0.4);
    ctx.lineTo(p.x - hx * P * 0.15, p.y - hy * P * 0.15);
    ctx.lineTo(p.x - hx * P * 0.4 + hy * P * 0.4, p.y - hy * P * 0.4 - hx * P * 0.4);
    ctx.closePath();
    ctx.fillStyle = pal.accent;
    ctx.fill();
  }

  // Pointer reach while attracting or repelling.
  const ptr = flock.pointer;
  if (ptr.active && ptr.mode !== 'off') {
    ctx.beginPath();
    ctx.arc(ptr.x, ptr.y, ptr.radius, 0, Math.PI * 2);
    ctx.setLineDash([4, 6]);
    ctx.strokeStyle = pal.faint;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.setLineDash([]);
  }
}
