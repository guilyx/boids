import { describe, expect, it } from 'vitest';
import { len, limit, setMag, steer, v2, wrap, wrapDelta } from '../src/vec';

describe('vec', () => {
  it('len is the euclidean norm', () => {
    expect(len(3, 4)).toBe(5);
    expect(len(0, 0)).toBe(0);
  });

  it('setMag keeps direction and sets length', () => {
    const o = setMag(v2(), 3, 4, 10);
    expect(o.x).toBeCloseTo(6);
    expect(o.y).toBeCloseTo(8);
    expect(setMag(v2(), 0, 0, 5)).toEqual({ x: 0, y: 0 });
  });

  it('limit only shortens', () => {
    expect(limit(v2(), 3, 4, 10)).toEqual({ x: 3, y: 4 });
    const o = limit(v2(), 30, 40, 5);
    expect(len(o.x, o.y)).toBeCloseTo(5);
    expect(o.x / o.y).toBeCloseTo(0.75);
  });

  it('wrapDelta takes the short way round', () => {
    expect(wrapDelta(10, 20, 100)).toBe(10);
    expect(wrapDelta(5, 95, 100)).toBe(-10);
    expect(wrapDelta(95, 5, 100)).toBe(10);
  });

  it('wrap folds into [0, size)', () => {
    expect(wrap(105, 100)).toBe(5);
    expect(wrap(-5, 100)).toBe(95);
    expect(wrap(0, 100)).toBe(0);
  });

  it('steer is desired-at-max-speed minus velocity, capped', () => {
    // Moving right at 1, want to go up at maxSpeed 2: (0,2) - (1,0) = (-1,2).
    const o = steer(v2(), 0, 5, 1, 0, 2, 100);
    expect(o.x).toBeCloseTo(-1);
    expect(o.y).toBeCloseTo(2);
    const capped = steer(v2(), 0, 5, 1, 0, 2, 1);
    expect(len(capped.x, capped.y)).toBeCloseTo(1);
    expect(steer(v2(), 0, 0, 1, 0, 2, 1)).toEqual({ x: 0, y: 0 });
  });
});
