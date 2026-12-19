import type { Params } from './flock';

export interface Preset {
  id: string;
  name: string;
  blurb: string;
  params: Partial<Params>;
  /** boid count at a 1280×800 viewport; scaled by area */
  count: number;
  predators?: number;
  obstacles?: number;
  trails?: boolean;
}

export const PRESETS: Preset[] = [
  {
    id: 'murmuration',
    name: 'Murmuration',
    blurb: 'Thousands of small, fast birds. Strong alignment, tight spacing.',
    count: 3000,
    params: {
      maxSpeed: 210,
      maxForce: 320,
      perception: 50,
      separationRadius: 13,
      separation: 1.5,
      alignment: 1.8,
      cohesion: 1.0,
      wander: 0.05,
      edges: 'wrap',
      size: 5,
    },
    predators: 1,
  },
  {
    id: 'fish',
    name: 'Fish school',
    blurb: 'Fewer, larger fish in a tank. Walls, rocks and one shark.',
    count: 650,
    params: {
      maxSpeed: 115,
      maxForce: 220,
      perception: 62,
      separationRadius: 24,
      separation: 1.9,
      alignment: 1.7,
      cohesion: 0.7,
      wander: 0.08,
      edges: 'bounce',
      size: 9,
    },
    predators: 1,
    obstacles: 3,
  },
  {
    id: 'swarm',
    name: 'Swarm',
    blurb: 'Insects: almost no alignment, strong cohesion, lots of jitter.',
    count: 1400,
    params: {
      maxSpeed: 150,
      maxForce: 620,
      perception: 70,
      separationRadius: 12,
      separation: 1.2,
      alignment: 0.12,
      cohesion: 1.7,
      wander: 0.65,
      edges: 'wrap',
      size: 5,
    },
    trails: true,
  },
];

/** Scale a preset's count to the canvas area, so phones don't get 3,000 boids. */
export function scaledCount(preset: Preset, width: number, height: number): number {
  const k = Math.min(1.3, Math.max(0.3, (width * height) / (1280 * 800)));
  return Math.round((preset.count * k) / 50) * 50 || 50;
}
