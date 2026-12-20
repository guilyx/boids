# Learning notes: boids

Craig Reynolds' 1987 flocking model, built to learn how **simple local rules produce global
behaviour**, and then how to make thousands of agents fast enough to run at 60 fps. There are two
versions: a short Python one to read ([`python/boids.py`](../python/boids.py)) and a tuned
TypeScript one to play with ([`web/src/`](../web/src)). After reading this you should be able to
explain the three rules, the spatial hash that makes them cheap, and the numerical choices that keep
the simulation stable.

![About 2,150 boids in the murmuration preset splitting around a rock, with two predators (purple) and the HUD showing an order parameter of 0.67](learning/flock-predator-rock.png)

_A real run of the web build (`npm run build && npx vite preview` in `web/`) after adding a
predator and a rock. Headless Chromium with software rendering, so the fps counter is not
representative._

## Concept map

```mermaid
flowchart LR
  H[Spatial hash<br/>counting sort] --> N[Neighbours<br/>3x3 cells, capped at 20]
  N --> S[Separation]
  N --> A[Alignment]
  N --> C[Cohesion]
  S & A & C --> ST[Reynolds steering<br/>desired − velocity, capped]
  P[Predators, rocks, pointer, walls] --> ST
  ST --> I[Integrate after all forces<br/>semi-implicit Euler]
  I --> T[Torus or walls]
  I --> O[Order parameter<br/>emergence you can measure]
  L[Fixed 60 Hz timestep] --> I
```

- **Three local rules.** Separation, alignment, cohesion in one pass:
  [`flock.ts` L203–L290](../web/src/flock.ts#L203); Python reference:
  [`steering`](../python/boids.py#L75).
- **Steering behaviour.** `desired at max speed − current velocity`, capped:
  [`steer`](../web/src/vec.ts#L63).
- **Spatial hashing with a counting sort.** [`SpatialHash.build`](../web/src/hash.ts#L19); Python
  uses a dict of lists: [`_grid`](../python/boids.py#L135).
- **Bounded neighbourhoods.** [`MAX_NEIGHBOURS`](../web/src/flock.ts#L68) and the rotating ring scan
  ([L219–L224](../web/src/flock.ts#L219)).
- **Toroidal geometry.** [`wrapDelta`](../web/src/vec.ts#L46), [`wrap`](../web/src/vec.ts#L55).
- **Integration and time.** Two-phase update ([L352](../web/src/flock.ts#L352)) and a fixed-step
  accumulator in [`main.ts`](../web/src/main.ts#L427).
- **Measuring emergence.** Polarisation order parameter: [`stats`](../web/src/flock.ts#L494).

## Flashcards

<details>
<summary><b>Q:</b> What are the three boid rules, in one line each?</summary>

**A:** **Separation:** steer away from neighbours that are too close. **Alignment:** steer toward
the average heading of neighbours. **Cohesion:** steer toward their centre. No boid knows where
the flock is going; the shape emerges ([`flock.ts` L261–L290](../web/src/flock.ts#L261)).

</details>

<details>
<summary><b>Q:</b> What is a Reynolds "steering force"?</summary>

**A:** `steer = setMag(desired, maxSpeed) − velocity`, then clamp its length to `maxForce`
([`steer`](../web/src/vec.ts#L63)). It is the change of velocity needed to fly at full speed in the
desired direction, limited so a boid turns gradually instead of snapping.

</details>

<details>
<summary><b>Q:</b> The web version sums neighbour velocities and offsets instead of averaging them. Why is that fine?</summary>

**A:** `steer` rescales the desired vector to `maxSpeed` before using it, so only its **direction**
matters. The sum of offsets points the same way as `centroid − self`, and the sum of velocities the
same way as their mean. The Python version divides by the count
([`boids.py` L104–L108](../python/boids.py#L104)); the web one skips that division.

</details>

<details>
<summary><b>Q:</b> Why does separation push with <code>dx / d²</code>?</summary>

**A:** The vector `dx / d²` has length `1/d`: neighbours twice as close push twice as hard. Summing
those gives a direction dominated by the closest boid
([L266–L271](../web/src/flock.ts#L266)). The `1e6` guard stops a division by zero when two boids
overlap exactly.

</details>

<details>
<summary><b>Q:</b> Naively each boid checks every other boid. What does the spatial hash change?</summary>

**A:** Cells are at least `perception` wide, so all neighbours are in the boid's cell or the 8
around it. Per step that is O(n) to build plus O(n·k) to query (k = boids per 9 cells), instead of
O(n²). At 5,000 boids that is the difference between ~25 million pair checks and a few hundred
thousand.

</details>

<details>
<summary><b>Q:</b> How does the hash rebuild every frame with no allocation?</summary>

**A:** It is a **counting sort** keyed by cell ([`hash.ts` L41–L51](../web/src/hash.ts#L41)): count
boids per cell into `start[c + 1]`, prefix-sum so `start[c]` is where cell `c` begins, then place
each boid with a per-cell cursor. Items of cell `c` are `items[start[c] .. start[c+1])`. The typed
arrays only grow when the flock does.

</details>

<details>
<summary><b>Q:</b> Spot the bug that the <code>floor</code> (not <code>ceil</code>) in the hash avoids.</summary>

**A:** With `ceil`, the world would get a narrow last column. On a torus, a neighbour across the
wrap seam could then be **two** cells away and missed by a 3×3 search. `floor` makes every cell at
least `cellSize` wide ([comment, L28–L33](../web/src/hash.ts#L28)).

</details>

<details>
<summary><b>Q:</b> On a torus, what is the distance from x = 5 to x = 795 in an 800-wide world?</summary>

**A:** 10, not 790. [`wrapDelta`](../web/src/vec.ts#L46) takes the shorter way round by adding or
subtracting the world size when the raw delta is more than half of it. Forgetting this makes boids
at opposite edges ignore each other, or worse, steer across the whole screen.

</details>

<details>
<summary><b>Q:</b> Why cap each boid at 20 neighbours, and why rotate the scan start?</summary>

**A:** In a dense clump a 3×3 block can hold hundreds of boids, making a step quadratic again.
Starlings are reported to track about seven neighbours (Ballerini et al., 2008), so a cap is also
realistic. Because the scan stops at 20, always starting from the same side would bias every boid
that way; `rot = i % 8` spreads the starting cell ([L219–L224](../web/src/flock.ts#L219)).

</details>

<details>
<summary><b>Q:</b> Why compute every boid's force first and only then move them?</summary>

**A:** If boid 1 moved before boid 2 looked at it, results would depend on array order. Writing
forces to `ax/ay` and integrating in a second loop ([L352](../web/src/flock.ts#L352)) makes the
update synchronous, like double-buffering Conway's Game of Life. The Python `Flock.step` does the
same ([L151](../python/boids.py#L151)).

</details>

<details>
<summary><b>Q:</b> Which integrator is this, and why a fixed 60 Hz step?</summary>

**A:** Semi-implicit (symplectic) Euler: update velocity, then position with the **new** velocity.
The browser calls `frame` at 60, 120 or 144 Hz; an accumulator runs `step(1/60)` as many times as
the elapsed time needs, at most 3 per frame, then drops the backlog so a slow tab can't spiral
([`main.ts` L427–L441](../web/src/main.ts#L427)). Same dt every step = same flock at any refresh
rate.

</details>

<details>
<summary><b>Q:</b> What is the "order" number in the HUD?</summary>

**A:** The polarisation order parameter: average of every boid's **unit** heading, then its length
([`stats`](../web/src/flock.ts#L494)). 1 = all fly the same way, near 0 = random headings. It is the
standard measure in the Vicsek model of collective motion, and a test checks it rises with the
default rules.

</details>

<details>
<summary><b>Q:</b> Why is there a minimum speed?</summary>

**A:** Steering only changes velocity; without a floor, forces can cancel and leave a boid
hovering, which looks wrong for birds and makes `steer` degenerate. Speeds are clamped to
`[0.4·maxSpeed, maxSpeed]`, and a zero velocity gets a nudge
([L353–L368](../web/src/flock.ts#L353)).

</details>

<details>
<summary><b>Q:</b> Spot the limit in the Python version: what happens at the screen edge?</summary>

**A:** Positions wrap (`%= width`), but [`neighbours`](../python/boids.py#L141) looks up
`(cx + dx, cy + dy)` without wrapping the cell index, and offsets are not wrapped either. So a
boid at the left edge never sees one at the right edge, and flocks tear at the seam. The web version
handles both; its test "sees neighbours across the wrapped edge" pins it.

</details>

<details>
<summary><b>Q:</b> LeetCode-style: which classic problems hide here?</summary>

**A:**

- Counting sort + prefix sums: **LC 75 Sort Colors** and **LC 303 Range Sum Query**.
- "The 20 nearest neighbours" (what the cap approximates) is **LC 973 K Closest Points to Origin**
  (heap or quickselect). Here it takes the first 20 found, not the nearest: a deliberate speed
  trade.
- Indexing a ring with wrap-around is the modulo trick of **LC 503 Next Greater Element II**.
- Synchronous update is **LC 289 Game of Life**.

</details>

<details>
<summary><b>Q:</b> Interview: "simulate 10,000 moving particles that interact within radius r". What do you say?</summary>

**A:** Uniform grid with cell = r (or a k-d tree / quadtree if density varies a lot), rebuild per
frame with a counting sort, check 3×3 cells, compare squared distances (no `sqrt`), struct-of-arrays
storage, two-phase update and a fixed timestep. That is this repo, line for line.

</details>

## Try it yourself

1. **Field of view.** Boids see 360°. Make them ignore neighbours behind them (e.g. a 270° cone).
   <details><summary>Hint</summary>In the neighbour loop, skip <code>j</code> when the dot product
   of <code>(dx, dy)</code> with the boid's velocity is below <code>cos(135°)·|d|·|v|</code>.
   </details>

2. **Fix the Python seam.** Make `python/boids.py` see neighbours across the wrapped edge.
   <details><summary>Hint</summary>Wrap the cell index with <code>% cols</code> /
   <code>% rows</code> in <code>neighbours</code>, and wrap <code>offset</code> in
   <code>steering</code> the way <code>wrapDelta</code> does.</details>

3. **Nearest 7, not first 20.** Replace the cap with the 7 nearest neighbours and compare the order
   parameter and step time.
   <details><summary>Hint</summary>Keep a fixed-size max-heap (or a sorted array of 7) keyed by
   <code>d2</code> while scanning the 9 cells; still O(k) per boid.</details>

4. **Plot emergence.** Log `stats().order` every second for each preset and chart how fast order
   rises with `alignment` from 0 to 2.
   <details><summary>Hint</summary>Run <code>new Flock(w, h, params, seed)</code> in a Vitest or
   Node script so the run is seeded and repeatable.</details>

5. **Quadtree.** Implement a quadtree with the same `query` signature as `SpatialHash` and benchmark
   both on a uniform flock and on one tight clump.
   <details><summary>Hint</summary>The grid wins when density is even; the tree wins when most
   cells are empty. The existing hash tests ("query finds the same neighbours as brute force") work
   as a spec.</details>

## Go deeper

- Craig W. Reynolds, "Flocks, Herds, and Schools: A Distributed Behavioral Model", SIGGRAPH 1987.
- Craig W. Reynolds, "Steering Behaviors For Autonomous Characters", Game Developers Conference 1999.
- M. Ballerini et al., "Interaction ruling animal collective behavior depends on topological rather
  than metric distance", _PNAS_ 105(4), 2008.
- T. Vicsek et al., "Novel Type of Phase Transition in a System of Self-Driven Particles",
  _Physical Review Letters_ 75, 1995 (the order parameter).
- Glenn Fiedler, "Fix Your Timestep!" (Gaffer On Games), the fixed-step accumulator pattern.
- Christer Ericson, _Real-Time Collision Detection_, chapter 7 (spatial partitioning, uniform
  grids).
