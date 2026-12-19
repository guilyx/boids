# Security policy

## Supported versions

Only the latest code on `master` (and the site it deploys to
<https://guilyx.github.io/boids/>) is supported.

## Scope

The web simulation is a static page: no server, no accounts, no network
requests after load. It stores only your theme choice in `localStorage`. The
Python version runs locally and reads `config.yaml`.

Things that would count as security issues here: script injection through a
URL or the config file, a dependency with a known exploitable vulnerability,
or a workflow that leaks repository secrets.

## Reporting a vulnerability

Please report privately, not in a public issue:

- through GitHub's [private vulnerability reporting](https://github.com/guilyx/boids/security/advisories/new), or
- by email to erwin.lejeune15@gmail.com.

Include what you found, how to reproduce it, and the impact you expect. You'll
get an acknowledgement within 7 days and a plan or fix within 30. You'll be
credited in the fix unless you'd rather not be.
