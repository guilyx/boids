/**
 * Tiny 2D helpers. The hot loop in flock.ts works on raw numbers in typed
 * arrays, so these write into a reusable `out` object instead of allocating.
 */
export interface V2 {
  x: number;
  y: number;
}

export const v2 = (x = 0, y = 0): V2 => ({ x, y });

// Math.sqrt over Math.hypot throughout: hypot is several times slower in V8
// and these run per boid per frame.
export function len(x: number, y: number): number {
  return Math.sqrt(x * x + y * y);
}

/** Scale (x, y) to `mag`. A zero vector stays zero. */
export function setMag(out: V2, x: number, y: number, mag: number): V2 {
  const l = Math.sqrt(x * x + y * y);
  if (l === 0) {
    out.x = 0;
    out.y = 0;
  } else {
    out.x = (x / l) * mag;
    out.y = (y / l) * mag;
  }
  return out;
}

/** Clamp the length of (x, y) to at most `max`. */
export function limit(out: V2, x: number, y: number, max: number): V2 {
  const l2 = x * x + y * y;
  if (l2 > max * max) {
    const s = max / Math.sqrt(l2);
    out.x = x * s;
    out.y = y * s;
  } else {
    out.x = x;
    out.y = y;
  }
  return out;
}

/** Shortest signed delta from a to b on a ring of length `size` (toroidal worlds). */
export function wrapDelta(a: number, b: number, size: number): number {
  let d = b - a;
  const half = size / 2;
  if (d > half) d -= size;
  else if (d < -half) d += size;
  return d;
}

/** Bring v back into [0, size). */
export function wrap(v: number, size: number): number {
  return ((v % size) + size) % size;
}

/**
 * Reynolds steering: the change in velocity that turns `v` toward `desired`
 * (scaled to maxSpeed), capped at maxForce.
 */
export function steer(
  out: V2,
  desiredX: number,
  desiredY: number,
  vx: number,
  vy: number,
  maxSpeed: number,
  maxForce: number,
): V2 {
  setMag(out, desiredX, desiredY, maxSpeed);
  if (out.x === 0 && out.y === 0) return out;
  return limit(out, out.x - vx, out.y - vy, maxForce);
}
