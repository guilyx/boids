"""Run the pygame boids simulation."""

import argparse
import os
import sys

import yaml

from boids import DEFAULT_CONFIG, Flock


def load_config(path: str) -> dict:
    config = dict(DEFAULT_CONFIG)
    if path:
        with open(path) as f:
            data = yaml.safe_load(f) or {}
        config.update(data.get("boids", {}))
    return config


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(
        prog="boids",
        description="Simulate a flock with Craig Reynolds' boids rules.",
    )
    parser.add_argument(
        "-c", "--config", default="", help="YAML file with a `boids:` section (see config.yaml)"
    )
    parser.add_argument("-n", "--num-boids", type=int, help="override num_boids")
    parser.add_argument("--no-panel", action="store_true", help="don't open the Tk slider panel")
    parser.add_argument(
        "--headless",
        type=int,
        metavar="STEPS",
        help="run STEPS steps without a window and print the flock's order",
    )
    args = parser.parse_args(argv)

    config = load_config(args.config)
    if args.num_boids is not None:
        config["num_boids"] = args.num_boids

    if args.headless is not None:
        flock = Flock(config, seed=1)
        for _ in range(args.headless):
            flock.step()
        print(f"{len(flock.boids)} boids, order {flock.order():.2f} after {args.headless} steps")
        return 0

    print("Parameters: " + ", ".join(f"{k}={v}" for k, v in config.items()))
    from ui import GraphicInterface  # imported late so --headless needs no display

    GraphicInterface(config, panel=not args.no_panel).start(Flock(config))
    return 0


if __name__ == "__main__":
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    sys.exit(main())
