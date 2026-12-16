import { LIGHT_FRAME_MS } from "@/lib/timing";
import { resolveSun, type Viewport } from "./rig";
import { quantizeSample, sampleLight, type LightSample, type Rect, type Sun } from "./sample";
import {
  SUN,
  SUN_DELTA_EPS,
  SUN_GAINS,
  SUN_ROLES,
  clampSample,
  createSun,
  motionAmp,
  unitVector,
  vectorDelta,
  type LightMotion,
  type PointerOffset,
  type SunAmp,
  type SunHandle,
  type SunRole,
  type SunTokens,
  type SunVector,
} from "./sun";

const MARGIN = 64;
const DEFAULT_HEIGHT = 4;
const WRITE_STEP = 0.001;
const SCROLL_SETTLE_MS = 120;
const POINTER_STEP = 0.0025;
const SAMPLE_VARS = ["--l-x", "--l-y", "--l-z", "--l-i", "--l-hx", "--l-hy"] as const;
const LIGHT_STYLE_VARS: readonly string[] = [
  "--light-azimuth",
  "--light-sun-elevation",
  "--light-sun-distance",
  "--light-sun-falloff",
  ...SUN_ROLES.map((role) => `--light-parallax-k-${role}`),
];

interface Entry {
  node: HTMLElement;
  role: SunRole;
  height: number | null;
  sample: LightSample | null;
  rect: Rect | null;
  visible: boolean;
  stopResize: () => void;
  stopVisible: () => void;
}

interface Lit {
  entry: Entry;
  rect: Rect;
  height: number;
}

const entries = new Map<HTMLElement, Entry>();

let frame = 0;
let pending: "layout" | "sun" | null = null;
let sunFrameAt = 0;
let lastTick = 0;
let listening = false;
let focused = true;
let dialDirty = true;
let scrolling = false;
let scrollTimer = 0;
let pointer: PointerOffset | null = null;
let visibility: IntersectionObserver | null = null;
let visibilityCtor: typeof IntersectionObserver | null = null;
let themeObserver: MutationObserver | null = null;
let sizeObserver: ResizeObserver | null = null;
let reduced: MediaQueryList | null = null;
let transparency: MediaQueryList | null = null;
let coarse: MediaQueryList | null = null;

let tokens: SunTokens = SUN;
let amp: SunAmp = { az: 0, el: 0 };
let gains: Record<SunRole, number> = { ...SUN_GAINS };
let base: SunAmp = { az: SUN.bearing, el: SUN.elevation };
let sun: SunHandle | null = null;
let signature = "";
let lightStyle = "";
let lastVector: SunVector = unitVector(base.az, base.el);

function toNumber(raw: string, fallback: number): number {
  const match = /-?\d*\.?\d+/.exec(raw);
  if (match === null) return fallback;
  const value = Number(match[0]);
  return Number.isFinite(value) ? value : fallback;
}

function snapTight(value: number): number {
  const rounded = Math.round(value / WRITE_STEP) * WRITE_STEP;
  return rounded === 0 ? 0 : rounded;
}

function mode(): LightMotion {
  const value = document.documentElement.dataset.lightMotion;
  return value === "off" || value === "full" ? value : "subtle";
}

function isSunRole(value: string): value is SunRole {
  return SUN_ROLES.some((role) => role === value);
}

function roleOf(node: HTMLElement): SunRole {
  const value = node.dataset.role ?? "";
  if (value === "chrome" || value === "pill") return "control";
  return isSunRole(value) ? value : "pane";
}

function readHeight(node: HTMLElement): number | null {
  const style = getComputedStyle(node);
  const surface = style.getPropertyValue("--surface-light").trim();
  if (surface === "") return null;
  if (surface === "none") return DEFAULT_HEIGHT;
  return toNumber(style.getPropertyValue("--l-h0"), DEFAULT_HEIGHT);
}

const HEIGHT_CACHE = new Map<string, number | null>();
const HEIGHT_CONTEXT_DEPTH = 3;

function attributeKey(node: HTMLElement): string {
  return Object.keys(node.dataset)
    .toSorted()
    .map((name) => `${name}=${node.dataset[name] ?? ""}`)
    .join(",");
}

function ancestryKey(node: HTMLElement): string {
  const ancestors: string[] = [];
  for (
    let parent = node.parentElement;
    parent !== null && ancestors.length < HEIGHT_CONTEXT_DEPTH;
    parent = parent.parentElement
  ) {
    const { role, material, stack, shell } = parent.dataset;
    if (
      role === undefined &&
      material === undefined &&
      stack === undefined &&
      shell === undefined
    ) {
      continue;
    }
    ancestors.push(`${role ?? ""}:${material ?? ""}:${stack ?? ""}:${shell ?? ""}`);
  }
  return ancestors.join(">");
}

function heightKey(node: HTMLElement): string {
  return `${node.tagName}/${attributeKey(node)}/${ancestryKey(node)}`;
}

function heightOf(node: HTMLElement): number | null {
  const key = heightKey(node);
  const cached = HEIGHT_CACHE.get(key);
  if (cached !== undefined) return cached;
  const height = readHeight(node);
  HEIGHT_CACHE.set(key, height);
  return height;
}

function resolveHeight(entry: Entry): number | null {
  entry.height ??= heightOf(entry.node);
  return entry.height;
}

function invalidateHeights(): void {
  HEIGHT_CACHE.clear();
  for (const entry of entries.values()) entry.height = null;
}

function sameSample(a: LightSample, b: LightSample): boolean {
  return a.x === b.x && a.y === b.y && a.z === b.z && a.i === b.i && a.hx === b.hx && a.hy === b.hy;
}

function write(entry: Entry, next: LightSample): void {
  const previous = entry.sample;
  entry.sample = next;
  if (previous !== null && sameSample(previous, next)) return;

  const { style } = entry.node;
  style.setProperty("--l-x", String(next.x));
  style.setProperty("--l-y", String(next.y));
  style.setProperty("--l-z", String(next.z));
  style.setProperty("--l-i", String(next.i));
  style.setProperty("--l-hx", String(next.hx));
  style.setProperty("--l-hy", String(next.hy));
}

function clear(entry: Entry): void {
  if (entry.sample === null) return;
  entry.sample = null;
  const { style } = entry.node;
  for (const name of SAMPLE_VARS) style.removeProperty(name);
}

function quantizeTight(sample: LightSample): LightSample {
  return {
    x: snapTight(sample.x),
    y: snapTight(sample.y),
    z: snapTight(sample.z),
    i: snapTight(sample.i),
    hx: snapTight(sample.hx),
    hy: snapTight(sample.hy),
  };
}

function readDial(): { tokens: SunTokens; amp: SunAmp; gains: Record<SunRole, number> } {
  const style = getComputedStyle(document.documentElement);
  const read = (name: string, fallback: number): number =>
    toNumber(style.getPropertyValue(name), fallback);
  const motion = motionAmp(
    mode(),
    reduced?.matches === true || transparency?.matches === true,
    coarse?.matches === true,
  );
  const nextGains = { ...SUN_GAINS };
  for (const role of SUN_ROLES) {
    nextGains[role] = read(`--light-parallax-k-${role}`, SUN_GAINS[role]);
  }
  return {
    tokens: {
      bearing: read("--light-azimuth", SUN.bearing),
      elevation: read("--light-sun-elevation", SUN.elevation),
      distance: read("--light-sun-distance", SUN.distance),
      falloff: read("--light-sun-falloff", SUN.falloff),
    },
    amp: motion,
    gains: nextGains,
  };
}

function refresh(): void {
  if (!dialDirty && sun !== null) return;
  dialDirty = false;
  const dial = readDial();
  const next = [
    dial.tokens.bearing,
    dial.tokens.elevation,
    dial.tokens.distance,
    dial.tokens.falloff,
    dial.amp.az,
    dial.amp.el,
    ...SUN_ROLES.map((role) => dial.gains[role]),
  ].join("|");

  tokens = dial.tokens;
  amp = dial.amp;
  gains = dial.gains;
  base = { az: tokens.bearing, el: tokens.elevation };
  if (next === signature && sun !== null) return;

  signature = next;
  sun = createSun({ base, amp, gains });
  lastVector = unitVector(base.az, base.el);
}

function layerSun(role: SunRole): SunAmp {
  return sun?.layer(role) ?? base;
}

function sky(cache: Map<SunRole, Sun>, role: SunRole, viewport: Viewport): Sun {
  const hit = cache.get(role);
  if (hit !== undefined) return hit;
  const at = layerSun(role);
  const resolved = resolveSun({ ...tokens, bearing: at.az, elevation: at.el }, viewport);
  cache.set(role, resolved);
  return resolved;
}

function entrySample(
  entry: Entry,
  rect: Rect,
  cache: Map<SunRole, Sun>,
  baseSun: Sun,
  viewport: Viewport,
  height: number,
): LightSample {
  const ceiling = quantizeSample(sampleLight(baseSun, rect, height));
  const cap = ceiling.i * ceiling.z;
  const lit = clampSample(sampleLight(sky(cache, entry.role, viewport), rect, height), ceiling);
  const tight = quantizeTight(lit);
  if (tight.i * tight.z <= cap) return tight;
  tight.i = Math.floor(cap / tight.z / WRITE_STEP) * WRITE_STEP;
  return tight;
}

function syncRect(entry: Entry, box: Rect): Rect {
  const rect = entry.rect;
  if (rect === null) return { left: box.left, top: box.top, width: box.width, height: box.height };
  rect.left = box.left;
  rect.top = box.top;
  rect.width = box.width;
  rect.height = box.height;
  return rect;
}

function schedule(kind: "layout" | "sun" = "sun"): void {
  if (entries.size === 0) return;
  if (pending !== "layout") pending = kind;
  if (frame !== 0) return;
  frame = requestAnimationFrame(pass);
}

function layoutPass(): void {
  refresh();
  const started = performance.now();
  const viewport = { width: window.innerWidth, height: window.innerHeight };
  const baseSun = resolveSun(tokens, viewport);
  const lit: Lit[] = [];

  for (const entry of entries.values()) {
    if (gains[entry.role] === 0) {
      clear(entry);
      continue;
    }
    if (!entry.visible) continue;
    const height = resolveHeight(entry);
    if (height === null) continue;
    const box = entry.node.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) continue;
    if (
      box.bottom < -MARGIN ||
      box.top > viewport.height + MARGIN ||
      box.right < -MARGIN ||
      box.left > viewport.width + MARGIN
    ) {
      continue;
    }
    const rect = syncRect(entry, box);
    entry.rect = rect;
    lit.push({ entry, rect, height });
  }

  for (const { entry, rect, height } of lit) {
    write(entry, quantizeSample(sampleLight(baseSun, rect, height)));
  }

  if (import.meta.env.DEV) {
    Reflect.set(globalThis, "__lightPassMs", performance.now() - started);
  }
}

function sunPass(now: number): void {
  if (sun === null || pointer === null || (amp.az === 0 && amp.el === 0)) return;
  if (now - sunFrameAt < LIGHT_FRAME_MS) {
    schedule("sun");
    return;
  }
  sunFrameAt = now;

  if (document.hidden || !focused) return;

  const started = performance.now();
  const viewport = { width: window.innerWidth, height: window.innerHeight };
  const dt = lastTick === 0 ? 0 : (now - lastTick) / 1000;
  lastTick = now;
  const state = sun.step(dt, pointer);

  if (vectorDelta(lastVector, state) >= SUN_DELTA_EPS) {
    lastVector = { x: state.x, y: state.y, z: state.z };
    const baseSun = resolveSun(tokens, viewport);
    const cache = new Map<SunRole, Sun>();
    for (const entry of entries.values()) {
      const height = entry.height;
      if (!entry.visible || entry.rect === null || height === null || gains[entry.role] === 0) {
        continue;
      }
      write(entry, entrySample(entry, entry.rect, cache, baseSun, viewport, height));
    }
  }

  if (import.meta.env.DEV) {
    Reflect.set(globalThis, "__lightSunMs", performance.now() - started);
  }

  if (!state.settled) schedule("sun");
}

function pass(now: number): void {
  frame = 0;
  const kind = pending ?? "sun";
  pending = null;
  if (entries.size === 0) return;
  if (kind === "layout") layoutPass();
  else sunPass(now);
}

const onIntersect = (records: IntersectionObserverEntry[]): void => {
  const revealed: Entry[] = [];
  for (const record of records) {
    const node = record.target;
    if (!(node instanceof HTMLElement)) continue;
    const entry = entries.get(node);
    if (entry === undefined) continue;
    const box = record.boundingClientRect;
    const shown = record.isIntersecting && box.width > 0 && box.height > 0;
    if (box.width > 0 && box.height > 0) {
      entry.rect = { left: box.left, top: box.top, width: box.width, height: box.height };
    }
    if (shown === entry.visible) continue;
    entry.visible = shown;
    if (shown) revealed.push(entry);
  }
  if (revealed.length === 0) return;

  refresh();
  const viewport = { width: window.innerWidth, height: window.innerHeight };
  const baseSun = resolveSun(tokens, viewport);
  const lit: Lit[] = [];
  for (const entry of revealed) {
    if (gains[entry.role] === 0) {
      clear(entry);
      continue;
    }
    const height = resolveHeight(entry);
    if (entry.rect === null || height === null) continue;
    lit.push({ entry, rect: entry.rect, height });
  }
  for (const { entry, rect, height } of lit) {
    write(entry, quantizeSample(sampleLight(baseSun, rect, height)));
  }
};

function isObserverCtor(value: unknown): value is typeof IntersectionObserver {
  return typeof value === "function";
}

function observerCtor(): typeof IntersectionObserver | null {
  const value: unknown = Reflect.get(globalThis, "IntersectionObserver");
  return isObserverCtor(value) ? value : null;
}

function trackVisibility(entry: Entry): () => void {
  const Observer = observerCtor();
  if (Observer === null) return () => {};
  if (visibility === null || visibilityCtor !== Observer) {
    visibility?.disconnect();
    visibility = new Observer(onIntersect, { rootMargin: `${MARGIN}px` });
    visibilityCtor = Observer;
    for (const existing of entries.values()) visibility.observe(existing.node);
  }
  visibility.observe(entry.node);
  return () => {
    visibility?.unobserve(entry.node);
  };
}

function lightStyleKey(): string {
  const { style } = document.documentElement;
  return LIGHT_STYLE_VARS.map((name) => style.getPropertyValue(name)).join("|");
}

const onLayout = (): void => {
  if (scrolling) return;
  schedule("layout");
};

const onScrollEnd = (): void => {
  if (scrollTimer !== 0) {
    window.clearTimeout(scrollTimer);
    scrollTimer = 0;
  }
  if (!scrolling) return;
  scrolling = false;
  schedule("layout");
};

const onScroll = (): void => {
  scrolling = true;
  if (scrollTimer !== 0) window.clearTimeout(scrollTimer);
  scrollTimer = window.setTimeout(onScrollEnd, SCROLL_SETTLE_MS);
};

const onDial = (): void => {
  dialDirty = true;
  invalidateHeights();
  onLayout();
};

const onRootAttribute = (records: MutationRecord[]): void => {
  const next = lightStyleKey();
  if (records.every((record) => record.attributeName === "style") && next === lightStyle) return;
  lightStyle = next;
  onDial();
};

function trackSize(node: HTMLElement): () => void {
  if (typeof ResizeObserver === "undefined") return () => {};
  sizeObserver ??= new ResizeObserver(onLayout);
  sizeObserver.observe(node);
  return () => {
    sizeObserver?.unobserve(node);
  };
}

const onPointerMove = (event: PointerEvent): void => {
  if (amp.az === 0 && amp.el === 0) return;
  const width = window.innerWidth;
  const height = window.innerHeight;
  if (width === 0 || height === 0) return;
  const u = (event.clientX - width / 2) / (width / 2);
  const v = (event.clientY - height / 2) / (height / 2);
  if (
    pointer !== null &&
    Math.abs(pointer.u - u) < POINTER_STEP &&
    Math.abs(pointer.v - v) < POINTER_STEP
  ) {
    return;
  }
  pointer = { u, v };
  schedule("sun");
};

const onBlur = (): void => {
  focused = false;
};

const onFocus = (): void => {
  focused = true;
  schedule("sun");
};

const onVisibility = (): void => {
  if (document.visibilityState !== "visible") return;
  schedule("sun");
};

function ensureMedia(): void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
  reduced ??= window.matchMedia("(prefers-reduced-motion: reduce)");
  transparency ??= window.matchMedia("(prefers-reduced-transparency: reduce)");
  coarse ??= window.matchMedia("(pointer: coarse)");
}

function listen(): void {
  if (listening) return;
  listening = true;
  ensureMedia();
  window.addEventListener("resize", onLayout, { passive: true });
  window.addEventListener("scroll", onScroll, { passive: true, capture: true });
  window.addEventListener("scrollend", onScrollEnd, { passive: true, capture: true });
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("blur", onBlur);
  window.addEventListener("focus", onFocus);
  document.addEventListener("visibilitychange", onVisibility);
  reduced?.addEventListener("change", onDial);
  transparency?.addEventListener("change", onDial);
  coarse?.addEventListener("change", onDial);
  if (typeof MutationObserver === "function") {
    lightStyle = lightStyleKey();
    themeObserver = new MutationObserver(onRootAttribute);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-light-motion", "style"],
    });
  }
}

function unlisten(): void {
  if (!listening) return;
  listening = false;
  window.removeEventListener("resize", onLayout);
  window.removeEventListener("scroll", onScroll, { capture: true });
  window.removeEventListener("scrollend", onScrollEnd, { capture: true });
  window.removeEventListener("pointermove", onPointerMove);
  window.removeEventListener("blur", onBlur);
  window.removeEventListener("focus", onFocus);
  document.removeEventListener("visibilitychange", onVisibility);
  reduced?.removeEventListener("change", onDial);
  transparency?.removeEventListener("change", onDial);
  coarse?.removeEventListener("change", onDial);
  themeObserver?.disconnect();
  themeObserver = null;
  visibility?.disconnect();
  visibility = null;
  visibilityCtor = null;
  sizeObserver?.disconnect();
  sizeObserver = null;
  if (scrollTimer !== 0) {
    window.clearTimeout(scrollTimer);
    scrollTimer = 0;
  }
  scrolling = false;
  pointer = null;
  focused = true;
  lastTick = 0;
  sunFrameAt = 0;
  signature = "";
  lightStyle = "";
  dialDirty = true;
  sun = null;
  invalidateHeights();
}

export interface LightOptions {
  /** Writes the first sample before paint: a freshly portalled surface never shows the CSS fallback. */
  prime?: boolean;
}

function prime(entry: Entry): void {
  refresh();
  if (gains[entry.role] === 0) return;
  const height = resolveHeight(entry);
  if (height === null) return;
  const viewport = { width: window.innerWidth, height: window.innerHeight };
  const box = entry.node.getBoundingClientRect();
  if (box.width === 0 || box.height === 0) return;
  const rect = syncRect(entry, box);
  entry.rect = rect;
  write(entry, quantizeSample(sampleLight(resolveSun(tokens, viewport), rect, height)));
}

export function resetLightRegistry(): void {
  for (const entry of entries.values()) {
    entry.stopResize();
    entry.stopVisible();
  }
  entries.clear();
  if (frame !== 0) {
    cancelAnimationFrame(frame);
    frame = 0;
  }
  pending = null;
  unlisten();
  visibility?.disconnect();
  visibility = null;
  visibilityCtor = null;
  sizeObserver?.disconnect();
  sizeObserver = null;
  if (scrollTimer !== 0) {
    window.clearTimeout(scrollTimer);
    scrollTimer = 0;
  }
  scrolling = false;
  dialDirty = true;
  sun = null;
  signature = "";
  invalidateHeights();
}

export function registerLight(node: HTMLElement, options: LightOptions = {}): () => void {
  if (entries.has(node)) return () => {};
  if (!node.matches("[data-light], [data-material]")) return () => {};

  const observing = observerCtor() !== null;
  const entry: Entry = {
    node,
    role: roleOf(node),
    height: null,
    sample: null,
    rect: null,
    visible: !observing,
    stopResize: trackSize(node),
    stopVisible: () => {},
  };
  entry.stopVisible = trackVisibility(entry);
  entries.set(node, entry);
  if (options.prime === true) prime(entry);
  listen();
  if (!observing) schedule("layout");

  return () => {
    entry.stopResize();
    entry.stopVisible();
    entries.delete(node);
    if (entries.size > 0) return;
    if (frame !== 0) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
    pending = null;
    unlisten();
  };
}
