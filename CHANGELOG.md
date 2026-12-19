# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Contributing guide, code of conduct, security policy, issue forms and PR template.
- ESLint and Prettier for `web/`, Ruff for `python/`, all run in CI.
- Dependabot for npm, pip and GitHub Actions.
- README screenshots, badges and a scripts table.

## [2.0.0] - 2026-12-19

### Added

- In-browser simulation in `web/`: TypeScript on a 2D canvas, up to 5,000
  boids with a counting-sort spatial hash and a 20-neighbour cap.
- Live controls for every rule weight and radius, attract/repel, predators,
  rocks, wrap or wall edges, trails, presets (murmuration, fish school, swarm),
  pause and step, an fps / count / order HUD.
- A "three rules" panel with a diagram per rule; `prefers-reduced-motion`
  starts the sim paused; light and dark themes.
- GitHub Pages deploy and CI for both the web and Python versions.
- Python `--headless` mode and a pytest suite.

### Fixed

- Web: boids missed neighbours across the screen edge in wrap mode when the
  width wasn't a multiple of the grid cell size.
- Python: the Tk slider panel ran in a separate process and never affected the
  flock; it now runs inside the pygame loop and is skipped if Tk is missing.
- Python: neighbour search no longer compares every boid with every other, and
  the window uses the configured height.

### Changed

- Python code moved to `python/`; `pyyaml` added to `requirements.txt`.

## [1.x] - 2023

- The original Python and pygame implementation.

[Unreleased]: https://github.com/guilyx/boids/compare/master...HEAD
[2.0.0]: https://github.com/guilyx/boids/pull/1
