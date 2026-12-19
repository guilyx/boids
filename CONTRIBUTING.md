# Contributing

Thanks for taking the time. Bug reports, presets, performance work and new
language implementations are all welcome.

## Before you start

- **Bugs and ideas:** open an issue with the [bug report](https://github.com/guilyx/boids/issues/new?template=bug_report.yml)
  or [feature request](https://github.com/guilyx/boids/issues/new?template=feature_request.yml) form.
- **Security problems:** don't open an issue. See [SECURITY.md](SECURITY.md).
- **Bigger changes:** open an issue first so we can agree on the shape before you write it.

## Setup

### Web (`web/`)

Node 22 (see `.nvmrc`; `nvm use` picks it up).

```bash
cd web
npm ci
npm run dev      # http://localhost:5173
npm run check    # typecheck + lint + format check + tests
```

### Python (`python/`)

Python 3.10 or newer.

```bash
cd python
pip install -r requirements.txt pytest ruff
ruff check . && ruff format --check .
pytest -q
```

## Making a change

1. Fork, then branch from `master`: `fix/wrap-neighbours`, `feat/rust-impl`, `docs/readme`.
2. Keep the change focused. One concern per PR.
3. Add or update tests for any logic change. The three rules, the vector maths
   and the spatial hash all have unit tests; follow their style.
4. Run the checks above. CI runs the same ones.
5. Write commits in [Conventional Commits](https://www.conventionalcommits.org/) form:
   `feat: add a Rust implementation`, `fix(web): wrap neighbours across the edge`.
6. Open a PR and fill in the template.

## Adding a language

The repo aims for one readable implementation per language. A new one should:

- live in its own folder (`rust/`, `go/`, ...),
- implement separation, alignment and cohesion as described in the README,
- read its parameters from `config.yaml`,
- come with a test for each rule and a short README section on how to run it,
- add a CI job that runs those tests.

## Code style

- TypeScript: ESLint + Prettier (`npm run lint`, `npm run format`).
- Python: Ruff for lint and format.
- `.editorconfig` covers the rest.

## Code of conduct

This project follows the [Contributor Covenant](CODE_OF_CONDUCT.md). By taking
part you agree to it.
