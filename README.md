# boids

Craig Reynolds' flocking model, twice: a fast in-browser version you can play
with, and a small Python one you can read in an afternoon.

[![ci](https://github.com/guilyx/boids/actions/workflows/ci.yml/badge.svg)](https://github.com/guilyx/boids/actions/workflows/ci.yml)
[![pages](https://github.com/guilyx/boids/actions/workflows/pages.yml/badge.svg)](https://github.com/guilyx/boids/actions/workflows/pages.yml)
[![license: MIT](https://img.shields.io/badge/license-MIT-8b95f0?style=flat)](LICENSE)
[![live demo](https://img.shields.io/badge/demo-guilyx.github.io%2Fboids-8b95f0?style=flat)](https://guilyx.github.io/boids/)

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/screenshot-light.png">
  <img alt="A murmuration of about 2,000 boids on a dark canvas, with the presets and rule sliders in a side panel" src="docs/screenshot.png">
</picture>

**[Open the simulation →](https://guilyx.github.io/boids/)**

Each boid sees only the neighbours inside its vision radius and steers by three
rules. Nothing tells the flock where to go.

| Rule | What the boid does |
| :--- | :--- |
| Separation | moves away from neighbours that are too close |
| Alignment | turns toward the average heading of its neighbours |
| Cohesion | steers toward the centre of its neighbours |

## Learn from this project

Emergent behaviour from three local rules, made fast with a counting-sort
spatial hash. [docs/LEARNING.md](docs/LEARNING.md) has flashcards, the
matching LeetCode-style problems and exercises.

## Features

- **Up to 5,000 boids** at 60 fps on a laptop. Neighbours come from a
  counting-sort spatial hash, rebuilt every frame with no allocation. A step
  for 5,000 boids takes about 3 ms in Node.
- **A neighbour cap.** Each boid listens to at most 20 neighbours, scanned
  from a rotating start so no side of the flock is favoured. Real starlings
  track about seven (Ballerini et al., PNAS 2008). The cap also keeps dense
  clumps from making a step quadratic.
- **Live controls** for the three rule weights, speed, agility, vision radius,
  personal space, jitter, boid size and count.
- **Pointer tools:** hold to attract or repel; tap to drop or remove predators
  (boids flee them) and rocks (boids steer round them).
- **Edges** that wrap like a torus or act as walls. Optional motion trails.
- **Presets:** murmuration, fish school, swarm. Counts scale with screen area.
- **A HUD** showing fps, boid count and the order parameter (1 when every boid
  heads the same way).
- Fixed 60 Hz steps, so the flock behaves the same at any refresh rate.
- **Accessibility:** follows `prefers-reduced-motion` (starts paused),
  keyboard shortcuts, ARIA radio groups, light and dark themes.

Keys: <kbd>Space</kbd> play/pause · <kbd>.</kbd> step · <kbd>R</kbd> scatter ·
<kbd>1</kbd>–<kbd>4</kbd> tools · <kbd>C</kbd> clear · <kbd>T</kbd> theme.

## Quick start

### Web

Needs Node 22 (`.nvmrc`).

```bash
cd web
npm ci
npm run dev          # http://localhost:5173
```

### Python

Needs Python 3.10+. pygame, with an optional Tk panel of sliders; if Tk is
missing it runs without the panel.

```bash
cd python
pip install -r requirements.txt
python main.py                      # window + slider panel
python main.py -c ../config.yaml -n 300
python main.py --headless 200       # no window; prints the flock's order
```

Keys: <kbd>Space</kbd> pause · <kbd>R</kbd> scatter · <kbd>Q</kbd> quit.

## Scripts

Run from `web/`.

| Script | What it does |
| :--- | :--- |
| `npm run dev` | Vite dev server with hot reload |
| `npm run build` | Typecheck, then build `dist/` for GitHub Pages under `/boids/` |
| `npm run build:single` | Build `dist-single/index.html`, one self-contained file |
| `npm run preview` | Serve the production build locally |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest: vector maths, spatial hash, the three rules |
| `npm run lint` | ESLint |
| `npm run format` | Prettier, write |
| `npm run format:check` | Prettier, check only |
| `npm run check` | typecheck + lint + format check + tests (what CI runs) |

Python, from `python/`: `pytest -q`, `ruff check .`, `ruff format .`.

## Project structure

```
boids/
├── config.yaml        shared parameters (used by the Python version)
├── web/               TypeScript + canvas simulation
│   ├── src/
│   │   ├── vec.ts     2D vector maths
│   │   ├── hash.ts    counting-sort spatial hash
│   │   ├── flock.ts   the three rules, predators, rocks, edges
│   │   ├── presets.ts murmuration, fish school, swarm
│   │   ├── render.ts  canvas drawing
│   │   └── main.ts    UI, controls, HUD
│   └── tests/         Vitest suites
├── python/            pygame implementation + pytest suite
└── docs/              README screenshots
```

## Deployment

Every push to `master` that touches `web/` builds the site and deploys it to
GitHub Pages through `.github/workflows/pages.yml`. The repository's Pages
source must be set to **GitHub Actions** (Settings → Pages).

## Other languages

The plan has always been one readable implementation per language. Python and
TypeScript are done. C++, Go, Rust, C, Ruby and Java are open: a PR adding one
should keep to the three rules above, take its parameters from `config.yaml`,
and come with a test for each rule. See [CONTRIBUTING.md](CONTRIBUTING.md#adding-a-language).

## Contributing

Issues and PRs are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) for setup,
checks and commit style, and the [code of conduct](CODE_OF_CONDUCT.md).
Changes are listed in [CHANGELOG.md](CHANGELOG.md).

## Security

Please report vulnerabilities privately; see [SECURITY.md](SECURITY.md).

## Credits

Craig Reynolds, [“Flocks, herds and schools: a distributed behavioral
model”](https://www.red3d.com/cwr/boids/), SIGGRAPH 1987. The neighbour cap
follows Ballerini et al., [“Interaction ruling animal collective
behavior…”](https://doi.org/10.1073/pnas.0711437105), PNAS 2008.

## License

[MIT](LICENSE) © 2023-2026 Erwin Lejeune
