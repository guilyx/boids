import './styles.css';
import { Flock, type Edges, type Params } from './flock';
import { PRESETS, scaledCount, type Preset } from './presets';
import { draw, readPalette, type Palette } from './render';

type Tool = 'attract' | 'repel' | 'predator' | 'obstacle';

const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;
const canvas = $<HTMLCanvasElement>('#sky');
const stage = $<HTMLElement>('#stage');
const ctx = canvas.getContext('2d', { alpha: false })!;

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

let dpr = Math.min(2, window.devicePixelRatio || 1);
let palette: Palette = readPalette(document.documentElement);
let running = !reducedMotion;
let trails = false;
let tool: Tool = 'attract';
let activePreset: string | null = PRESETS[0].id;

const rect = stage.getBoundingClientRect();
const flock = new Flock(Math.max(1, rect.width), Math.max(1, rect.height), {}, 42);

// ---------- sizing ----------
function fit(): void {
  const r = stage.getBoundingClientRect();
  const w = Math.max(1, Math.round(r.width));
  const h = Math.max(1, Math.round(r.height));
  dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  if (w !== flock.width || h !== flock.height) flock.resize(w, h);
  render();
}
new ResizeObserver(fit).observe(stage);

// ---------- sliders ----------
interface SliderDef {
  key: keyof Params;
  label: string;
  min: number;
  max: number;
  step: number;
  fmt?: (v: number) => string;
}

const ruleSliders: SliderDef[] = [
  { key: 'separation', label: 'Weight', min: 0, max: 4, step: 0.05 },
  { key: 'alignment', label: 'Weight', min: 0, max: 4, step: 0.05 },
  { key: 'cohesion', label: 'Weight', min: 0, max: 4, step: 0.05 },
];
const flockSliders: SliderDef[] = [
  {
    key: 'count',
    label: 'Boids',
    min: 50,
    max: 5000,
    step: 50,
    fmt: (v) => v.toLocaleString('en'),
  },
  { key: 'maxSpeed', label: 'Top speed', min: 30, max: 400, step: 5, fmt: (v) => `${v} px/s` },
  { key: 'maxForce', label: 'Agility', min: 40, max: 1000, step: 10, fmt: (v) => `${v} px/s²` },
  { key: 'perception', label: 'Vision radius', min: 12, max: 140, step: 1, fmt: (v) => `${v} px` },
  {
    key: 'separationRadius',
    label: 'Personal space',
    min: 4,
    max: 60,
    step: 1,
    fmt: (v) => `${v} px`,
  },
  { key: 'wander', label: 'Jitter', min: 0, max: 1, step: 0.01 },
  { key: 'size', label: 'Boid size', min: 3, max: 16, step: 0.5, fmt: (v) => `${v} px` },
];

const inputs = new Map<
  keyof Params,
  { input: HTMLInputElement; out: HTMLOutputElement; def: SliderDef }
>();

function makeSlider(def: SliderDef, labelPrefix = ''): HTMLElement {
  const id = `s-${def.key}`;
  const wrap = document.createElement('div');
  wrap.className = 'slider';
  const label = document.createElement('label');
  label.htmlFor = id;
  label.textContent = def.label;
  const out = document.createElement('output');
  out.htmlFor.add(id);
  const input = document.createElement('input');
  Object.assign(input, {
    type: 'range',
    id,
    min: String(def.min),
    max: String(def.max),
    step: String(def.step),
  });
  // "Weight" alone is ambiguous out of context; name rule sliders in full.
  if (labelPrefix) input.setAttribute('aria-label', `${labelPrefix} ${def.label.toLowerCase()}`);
  input.addEventListener('input', () => {
    const v = Number(input.value);
    if (def.key === 'count') flock.setCount(v);
    else (flock.params as unknown as Record<string, number>)[def.key] = v;
    syncSlider(def.key);
    markCustom();
    if (!running) render();
  });
  wrap.append(label, out, input);
  inputs.set(def.key, { input, out, def });
  return wrap;
}

function syncSlider(key: keyof Params): void {
  const s = inputs.get(key);
  if (!s) return;
  const v = flock.params[key] as number;
  s.input.value = String(v);
  const fmt = s.def.fmt ?? ((x: number) => x.toFixed(2));
  s.out.textContent = fmt(v);
  const pct = ((v - s.def.min) / (s.def.max - s.def.min)) * 100;
  s.input.style.setProperty('--pct', `${Math.max(0, Math.min(100, pct))}%`);
}

const ruleNames: Record<string, string> = {
  separation: 'Separation',
  alignment: 'Alignment',
  cohesion: 'Cohesion',
};
for (const def of ruleSliders) {
  $(`[data-slider="${def.key}"]`).append(makeSlider(def, ruleNames[def.key]));
}
const flockBox = $('#flock-sliders');
for (const def of flockSliders) flockBox.append(makeSlider(def));

function syncAll(): void {
  for (const key of inputs.keys()) syncSlider(key);
  for (const b of document.querySelectorAll<HTMLButtonElement>('#edges button')) {
    b.setAttribute('aria-checked', String(b.dataset.edges === flock.params.edges));
  }
  $<HTMLInputElement>('#trails').checked = trails;
  for (const b of document.querySelectorAll<HTMLButtonElement>('.preset')) {
    b.setAttribute('aria-pressed', String(b.dataset.preset === activePreset));
  }
  updateWorldCount();
}

function markCustom(): void {
  if (activePreset === null) return;
  activePreset = null;
  for (const b of document.querySelectorAll<HTMLButtonElement>('.preset'))
    b.setAttribute('aria-pressed', 'false');
}

// ---------- presets ----------
const presetBox = $('#presets');
for (const p of PRESETS) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'preset';
  b.dataset.preset = p.id;
  b.setAttribute('aria-pressed', 'false');
  b.innerHTML = '<strong></strong><span></span>';
  b.querySelector('strong')!.textContent = p.name;
  b.querySelector('span')!.textContent = p.blurb;
  b.addEventListener('click', () => applyPreset(p));
  presetBox.append(b);
}

function applyPreset(p: Preset): void {
  Object.assign(flock.params, p.params);
  flock.predators = [];
  flock.obstacles = [];
  flock.setCount(scaledCount(p, flock.width, flock.height));
  flock.reset();
  for (let i = 0; i < (p.obstacles ?? 0); i++) {
    const t = (i + 1) / ((p.obstacles ?? 0) + 1);
    flock.addObstacle(
      flock.width * t,
      flock.height * (0.35 + 0.3 * ((i % 2) as number)),
      Math.min(flock.width, flock.height) * 0.06 + 14,
    );
  }
  for (let i = 0; i < (p.predators ?? 0); i++)
    flock.addPredator(flock.width * 0.15, flock.height * 0.5);
  trails = !!p.trails;
  activePreset = p.id;
  syncAll();
  clearCanvas();
  render();
}

// ---------- world ----------
for (const b of document.querySelectorAll<HTMLButtonElement>('#edges button')) {
  b.addEventListener('click', () => {
    flock.params.edges = b.dataset.edges as Edges;
    markCustom();
    syncAll();
  });
}
radioKeys($('#edges'));
$<HTMLInputElement>('#trails').addEventListener('change', (e) => {
  trails = (e.target as HTMLInputElement).checked;
  clearCanvas();
  render();
});
$('#add-predator').addEventListener('click', () => {
  flock.addPredator(Math.random() * flock.width, Math.random() * flock.height);
  updateWorldCount();
  render();
});
$('#add-rock').addEventListener('click', () => {
  flock.addObstacle(
    flock.width * (0.15 + 0.7 * Math.random()),
    flock.height * (0.15 + 0.7 * Math.random()),
    24 + Math.random() * 24,
  );
  updateWorldCount();
  render();
});
$('#clear').addEventListener('click', clearWorld);

function clearWorld(): void {
  flock.predators = [];
  flock.obstacles = [];
  updateWorldCount();
  render();
}

function updateWorldCount(): void {
  const p = flock.predators.length;
  const o = flock.obstacles.length;
  $('#world-count').textContent =
    `${p} predator${p === 1 ? '' : 's'} · ${o} rock${o === 1 ? '' : 's'}`;
}

// ---------- toolbar ----------
const playBtn = $<HTMLButtonElement>('#play');
const notice = $<HTMLElement>('#notice');

function setRunning(on: boolean): void {
  running = on;
  playBtn.setAttribute('aria-pressed', String(on));
  playBtn.querySelector('.label')!.textContent = on ? 'Pause' : 'Play';
  playBtn.setAttribute('aria-label', on ? 'Pause' : 'Play');
  if (on) notice.hidden = true;
  last = performance.now();
}
playBtn.addEventListener('click', () => setRunning(!running));
$('#step').addEventListener('click', stepOnce);
$('#reset').addEventListener('click', () => {
  flock.reset(Math.floor(Math.random() * 1e9));
  clearCanvas();
  render();
});

function stepOnce(): void {
  if (running) setRunning(false);
  flock.step(1 / 60);
  render();
}

for (const b of document.querySelectorAll<HTMLButtonElement>('#tools button')) {
  b.addEventListener('click', () => setTool(b.dataset.tool as Tool));
}
radioKeys($('#tools'));

function setTool(t: Tool): void {
  tool = t;
  for (const b of document.querySelectorAll<HTMLButtonElement>('#tools button')) {
    const on = b.dataset.tool === t;
    b.setAttribute('aria-checked', String(on));
    b.tabIndex = on ? 0 : -1;
  }
  flock.pointer.mode = t === 'attract' || t === 'repel' ? t : 'off';
}

/** Arrow-key movement inside a radiogroup, per the WAI-ARIA pattern. */
function radioKeys(group: HTMLElement): void {
  const items = () => [...group.querySelectorAll<HTMLButtonElement>('[role="radio"]')];
  items().forEach((b) => (b.tabIndex = b.getAttribute('aria-checked') === 'true' ? 0 : -1));
  group.addEventListener('keydown', (e) => {
    const list = items();
    const i = list.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    let j = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') j = (i + 1) % list.length;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') j = (i - 1 + list.length) % list.length;
    if (j < 0) return;
    e.preventDefault();
    e.stopPropagation();
    list[j].click();
    list.forEach((b, k) => (b.tabIndex = k === j ? 0 : -1));
    list[j].focus();
  });
}

// ---------- pointer ----------
function toWorld(e: PointerEvent): { x: number; y: number } {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}
canvas.addEventListener('pointerdown', (e) => {
  const { x, y } = toWorld(e);
  if (tool === 'predator' || tool === 'obstacle') {
    if (!flock.removeAt(x, y)) {
      if (tool === 'predator') flock.addPredator(x, y);
      else flock.addObstacle(x, y, 30);
    }
    updateWorldCount();
    render();
    return;
  }
  canvas.setPointerCapture(e.pointerId);
  Object.assign(flock.pointer, { active: true, x, y });
  if (!running) render();
});
canvas.addEventListener('pointermove', (e) => {
  if (!flock.pointer.active) return;
  Object.assign(flock.pointer, toWorld(e));
  if (!running) render();
});
const release = () => {
  flock.pointer.active = false;
  if (!running) render();
};
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);

// ---------- keyboard ----------
window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const target = e.target as HTMLElement;
  const typing =
    target instanceof HTMLInputElement && target.type !== 'checkbox' && target.type !== 'range';
  if (typing) return;
  const onControl = target instanceof HTMLButtonElement || target instanceof HTMLInputElement;
  switch (e.key) {
    case ' ':
      if (onControl) return; // let Space activate the focused control
      e.preventDefault();
      setRunning(!running);
      break;
    case '.':
      stepOnce();
      break;
    case 'r':
    case 'R':
      $<HTMLButtonElement>('#reset').click();
      break;
    case 'c':
    case 'C':
      clearWorld();
      break;
    case 't':
    case 'T':
      toggleTheme();
      break;
    case '1':
    case '2':
    case '3':
    case '4':
      setTool((['attract', 'repel', 'predator', 'obstacle'] as Tool[])[Number(e.key) - 1]);
      break;
  }
});

// ---------- theme ----------
const themeBtn = $<HTMLButtonElement>('#theme');
function currentTheme(): 'light' | 'dark' {
  const set = document.documentElement.dataset.theme;
  if (set === 'light' || set === 'dark') return set;
  return matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}
function toggleTheme(): void {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem('boids-theme', next);
  } catch {
    /* storage can be unavailable; the toggle still works for this visit */
  }
  onTheme();
}
function onTheme(): void {
  palette = readPalette(document.documentElement);
  const t = currentTheme();
  themeBtn.setAttribute('aria-label', `Switch to ${t === 'dark' ? 'light' : 'dark'} theme`);
  clearCanvas();
  render();
}
themeBtn.addEventListener('click', toggleTheme);
matchMedia('(prefers-color-scheme: light)').addEventListener('change', onTheme);

// ---------- loop ----------
const STEP = 1 / 60;
let last = performance.now();
let acc = 0;
let fpsAvg = 60;
let hudTimer = 0;
const fpsEl = $('#fps');
const countEl = $('#nboids');
const orderEl = $('#order');

function clearCanvas(): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}

function render(): void {
  draw(ctx, flock, palette, dpr, trails && running);
}

function updateHud(): void {
  fpsEl.textContent = running ? String(Math.round(fpsAvg)) : '—';
  countEl.textContent = flock.n.toLocaleString('en');
  const order = flock.stats().order;
  orderEl.textContent = order.toFixed(2);
  canvas.setAttribute(
    'aria-label',
    `${flock.n} boids${running ? '' : ', paused'}. Order ${order.toFixed(2)} out of 1. ` +
      `${flock.predators.length} predators, ${flock.obstacles.length} rocks.`,
  );
}

function frame(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (running) {
    if (dt > 0) fpsAvg += (1 / dt - fpsAvg) * 0.08;
    acc += dt;
    let steps = 0;
    // Fixed steps keep the sim identical at any refresh rate; cap catch-up.
    while (acc >= STEP && steps < 3) {
      flock.step(STEP);
      acc -= STEP;
      steps++;
    }
    if (steps === 3) acc = 0;
    render();
  }
  hudTimer -= dt;
  if (hudTimer <= 0) {
    updateHud();
    hudTimer = 0.25;
  }
  requestAnimationFrame(frame);
}

// ---------- start ----------
setTool('attract');
fit();
applyPreset(PRESETS[0]);
setRunning(running);
if (reducedMotion) {
  notice.hidden = false;
  notice.textContent = 'Paused: your system asks for reduced motion. Press play to start.';
}
document.addEventListener('visibilitychange', () => {
  last = performance.now();
});
requestAnimationFrame(frame);
