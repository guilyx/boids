"""pygame window plus an optional Tk slider panel, both driven from one loop."""

from __future__ import annotations

import math

import pygame

from boids import Boid, Flock

# Ink & Iris (guilyx/branding)
BACKGROUND = (18, 20, 27)
BOID = (174, 179, 194)
TEXT = (133, 139, 156)

SLIDER_BOUNDS: dict[str, tuple[float, float]] = {
    "max_speed": (0.5, 8),
    "separation_radius": (3, 100),
    "alignment_radius": (3, 200),
    "cohesion_radius": (3, 200),
    "separation_force": (0, 1.2),
    "alignment_force": (0, 0.3),
    "cohesion_force": (0, 0.3),
}


class ControlPanel:
    """Tk sliders. Pumped with update() from the pygame loop instead of running
    its own mainloop in another process (which Tk does not support)."""

    def __init__(self, config: dict[str, float]):
        import tkinter as tk
        from tkinter import ttk

        self.window = tk.Tk()
        self.window.title("Boids controls")
        frame = ttk.Frame(self.window, padding=16)
        frame.pack()
        for row, (key, (lo, hi)) in enumerate(SLIDER_BOUNDS.items()):
            label = ttk.Label(frame, text=f"{key}: {config[key]:.3f}", width=26)
            label.grid(column=0, row=row, padx=4, pady=4, sticky="w")

            def on_change(value: str, key=key, label=label) -> None:
                config[key] = float(value)
                label.config(text=f"{key}: {float(value):.3f}")

            ttk.Scale(
                frame, from_=lo, to=hi, value=config[key], length=220, command=on_change
            ).grid(column=1, row=row, padx=4, pady=4)
        self.alive = True
        self.window.protocol("WM_DELETE_WINDOW", self.close)

    def pump(self) -> None:
        if self.alive:
            self.window.update()

    def close(self) -> None:
        if self.alive:
            self.alive = False
            self.window.destroy()


def open_panel(config: dict[str, float]) -> ControlPanel | None:
    try:
        return ControlPanel(config)
    except Exception as exc:  # no tkinter, or no display for it
        print(f"Control panel unavailable ({exc}); keyboard controls still work.")
        return None


class GraphicInterface:
    def __init__(self, config: dict[str, float], panel: bool = True):
        self.config = config
        pygame.init()
        self.screen = pygame.display.set_mode((int(config["width"]), int(config["height"])))
        pygame.display.set_caption("Boids")
        self.clock = pygame.time.Clock()
        self.font = pygame.font.SysFont("monospace", 14)
        self.panel = open_panel(config) if panel else None
        self.paused = False

    def draw_boid(self, boid: Boid) -> None:
        x, y = boid.position
        angle = math.atan2(boid.velocity.y, boid.velocity.x)
        c, s = math.cos(angle), math.sin(angle)
        points = [(6, 0), (-4, 3.5), (-2, 0), (-4, -3.5)]  # nose first
        pygame.draw.polygon(
            self.screen, BOID, [(x + c * px - s * py, y + s * px + c * py) for px, py in points]
        )

    def start(self, flock: Flock, max_frames: int | None = None) -> None:
        frames = 0
        running = True
        while running:
            for event in pygame.event.get():
                if event.type == pygame.QUIT:
                    running = False
                elif event.type == pygame.KEYDOWN:
                    if event.key in (pygame.K_ESCAPE, pygame.K_q):
                        running = False
                    elif event.key == pygame.K_SPACE:
                        self.paused = not self.paused
                    elif event.key == pygame.K_r:
                        flock.boids = Flock(self.config).boids
            if not self.paused:
                flock.step()

            self.screen.fill(BACKGROUND)
            for boid in flock.boids:
                self.draw_boid(boid)
            fps = self.clock.get_fps()
            hud = f"{len(flock.boids)} boids  order {flock.order():.2f}  {fps:.0f} fps"
            hud += "   space pause · r scatter · q quit" + ("   [paused]" if self.paused else "")
            self.screen.blit(self.font.render(hud, True, TEXT), (12, 10))
            pygame.display.flip()
            if self.panel:
                self.panel.pump()
            self.clock.tick(60)
            frames += 1
            if max_frames is not None and frames >= max_frames:
                running = False
        if self.panel:
            self.panel.close()
        pygame.quit()
