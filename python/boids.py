"""
Boids: Craig Reynolds' flocking model (1987).

Each boid steers by three local rules — separation, alignment, cohesion —
using only neighbours inside its vision radius. Neighbours are found through a
uniform grid, so a step costs O(n) instead of the O(n²) all-pairs scan.
"""

from __future__ import annotations

import random
from collections import defaultdict
from collections.abc import Iterable, Mapping

import pygame

Vector = pygame.Vector2

DEFAULT_CONFIG: dict[str, float] = {
    "width": 1000,
    "height": 800,
    "num_boids": 150,
    "max_speed": 3.0,
    "separation_radius": 15,
    "alignment_radius": 60,
    "cohesion_radius": 60,
    "separation_force": 0.8,
    "alignment_force": 0.05,
    "cohesion_force": 0.03,
}


def _steer(desired: Vector, velocity: Vector, max_speed: float, max_force: float) -> Vector:
    """Reynolds steering: turn toward `desired` at full speed, capped at max_force."""
    if desired.length_squared() == 0:
        return Vector(0, 0)
    force = desired.normalize() * max_speed - velocity
    if force.length() > max_force:
        force.scale_to_length(max_force)
    return force


class Boid:
    def __init__(
        self,
        config: Mapping[str, float],
        position: Vector | None = None,
        velocity: Vector | None = None,
        rng: random.Random | None = None,
    ):
        rng = rng or random
        self.position = (
            Vector(position)
            if position is not None
            else Vector(rng.uniform(0, config["width"]), rng.uniform(0, config["height"]))
        )
        if velocity is not None:
            self.velocity = Vector(velocity)
        else:
            self.velocity = Vector(rng.uniform(-1, 1), rng.uniform(-1, 1))
            if self.velocity.length_squared() == 0:
                self.velocity = Vector(1, 0)
            self.velocity.scale_to_length(config["max_speed"])

    # Kept for compatibility with the original API.
    def get_position(self) -> Vector:
        return self.position

    def get_velocity(self) -> Vector:
        return self.velocity

    def get_position_tuple(self) -> tuple[float, float]:
        return (self.position.x, self.position.y)

    def steering(self, neighbours: Iterable[Boid], config: Mapping[str, float]) -> Vector:
        """The summed separation + alignment + cohesion force from `neighbours`."""
        sep_r = config["separation_radius"]
        ali_r = config["alignment_radius"]
        coh_r = config["cohesion_radius"]
        max_speed = config["max_speed"]

        separation, alignment, cohesion = Vector(0, 0), Vector(0, 0), Vector(0, 0)
        n_sep = n_ali = n_coh = 0
        for other in neighbours:
            if other is self:
                continue
            offset = self.position - other.position
            distance = offset.length()
            if distance == 0:
                continue
            if distance < sep_r:
                separation += offset / (distance * distance)  # stronger when closer
                n_sep += 1
            if distance < ali_r:
                alignment += other.velocity
                n_ali += 1
            if distance < coh_r:
                cohesion += other.position
                n_coh += 1

        force = Vector(0, 0)
        if n_sep:
            force += _steer(separation, self.velocity, max_speed, config["separation_force"])
        if n_ali:
            force += _steer(alignment / n_ali, self.velocity, max_speed, config["alignment_force"])
        if n_coh:
            force += _steer(
                cohesion / n_coh - self.position, self.velocity, max_speed, config["cohesion_force"]
            )
        return force

    def apply(self, force: Vector, config: Mapping[str, float]) -> None:
        self.velocity += force
        if self.velocity.length() > config["max_speed"]:
            self.velocity.scale_to_length(config["max_speed"])
        self.position += self.velocity
        # Wrap around the screen.
        self.position.x %= config["width"]
        self.position.y %= config["height"]

    def update(self, boids: Iterable[Boid], config: Mapping[str, float] | None = None) -> None:
        """Original one-boid API: steer against `boids` and move."""
        config = config if config is not None else DEFAULT_CONFIG
        self.apply(self.steering(boids, config), config)


class Flock:
    """A set of boids, stepped together so the update order doesn't matter."""

    def __init__(self, config: Mapping[str, float], seed: int | None = None):
        self.config = config
        rng = random.Random(seed)
        self.boids: list[Boid] = [Boid(config, rng=rng) for _ in range(int(config["num_boids"]))]

    def _grid(self, cell: float) -> dict[tuple[int, int], list[Boid]]:
        grid: dict[tuple[int, int], list[Boid]] = defaultdict(list)
        for b in self.boids:
            grid[(int(b.position.x // cell), int(b.position.y // cell))].append(b)
        return grid

    def neighbours(
        self, boid: Boid, grid: dict[tuple[int, int], list[Boid]], cell: float
    ) -> list[Boid]:
        cx, cy = int(boid.position.x // cell), int(boid.position.y // cell)
        out: list[Boid] = []
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                out.extend(grid.get((cx + dx, cy + dy), ()))
        return out

    def step(self) -> None:
        cfg = self.config
        cell = max(cfg["separation_radius"], cfg["alignment_radius"], cfg["cohesion_radius"], 1)
        grid = self._grid(cell)
        forces = [b.steering(self.neighbours(b, grid, cell), cfg) for b in self.boids]
        for b, f in zip(self.boids, forces, strict=True):
            b.apply(f, cfg)

    def order(self) -> float:
        """Polarisation: 1.0 when every boid heads the same way, ~0 when random."""
        if not self.boids:
            return 0.0
        total = Vector(0, 0)
        for b in self.boids:
            if b.velocity.length_squared():
                total += b.velocity.normalize()
        return total.length() / len(self.boids)
