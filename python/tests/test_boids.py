import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ.setdefault("SDL_VIDEODRIVER", "dummy")

import pygame  # noqa: E402

from boids import DEFAULT_CONFIG, Boid, Flock  # noqa: E402
from main import main  # noqa: E402

V = pygame.Vector2


def cfg(**kw):
    c = dict(DEFAULT_CONFIG)
    c.update(separation_force=0, alignment_force=0, cohesion_force=0)
    c.update(kw)
    return c


def test_separation_pushes_apart():
    c = cfg(separation_force=1)
    a, b = Boid(c, V(500, 500), V(0, 1)), Boid(c, V(505, 500), V(0, 1))
    assert a.steering([a, b], c).x < 0


def test_alignment_turns_toward_average_heading():
    c = cfg(alignment_force=1)
    a, b = Boid(c, V(500, 500), V(3, 0)), Boid(c, V(520, 500), V(0, 3))
    assert a.steering([b], c).y > 0


def test_cohesion_pulls_toward_centre():
    c = cfg(cohesion_force=1)
    a = Boid(c, V(500, 500), V(3, 0))
    others = [Boid(c, V(520, 470), V(3, 0)), Boid(c, V(530, 480), V(3, 0))]
    assert a.steering(others, c).y < 0


def test_speed_is_capped_and_position_wraps():
    c = cfg(width=100, height=100, max_speed=2)
    b = Boid(c, V(99.5, 50), V(5, 0))
    b.apply(V(0, 0), c)
    assert b.velocity.length() <= 2 + 1e-9
    assert 0 <= b.position.x < 100


def test_grid_neighbours_match_brute_force():
    c = dict(DEFAULT_CONFIG, num_boids=300)
    flock = Flock(c, seed=3)
    cell = max(c["separation_radius"], c["alignment_radius"], c["cohesion_radius"])
    grid = flock._grid(cell)
    for b in flock.boids[::25]:
        near = {id(o) for o in flock.neighbours(b, grid, cell)}
        for o in flock.boids:
            if b.position.distance_to(o.position) < cell:
                assert id(o) in near


def test_flock_gets_more_ordered():
    flock = Flock(dict(DEFAULT_CONFIG, width=500, height=500, num_boids=120), seed=1)
    before = flock.order()
    for _ in range(300):
        flock.step()
    assert flock.order() > before + 0.2


def test_headless_cli(capsys):
    assert main(["--headless", "5", "-n", "20"]) == 0
    assert "20 boids" in capsys.readouterr().out
