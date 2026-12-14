import { registerLight } from "@/lib/light/registry";

const DEPTH_STEP = 10;

export const OVERLAY_LAYERS = {
  popover: "var(--z-popover)",
  scrim: "var(--z-scrim)",
  modal: "var(--z-modal)",
  toast: "var(--z-toast)",
  tooltip: "var(--z-tooltip)",
} as const;

export type OverlayLayer = keyof typeof OVERLAY_LAYERS;

export function overlayZ(layer: OverlayLayer, depth = 0): string {
  return `calc(${OVERLAY_LAYERS[layer]} + ${depth * DEPTH_STEP})`;
}

const OVERLAY_HOST_ID = "overlay-root";
const OVERLAY_HOST_CLASS = "overlay-host";
const LIGHT_TARGET = "[data-light], [data-material]";
const STACK_SCROLL_TARGET = [
  '[data-slot="dialog-content"]',
  '[data-slot="dropdown-menu-content"]',
  '[data-slot="popover-content"]',
  '[data-slot="tooltip-content"]',
].join(",");
const STACK_STATIC_TARGET = "[data-sonner-toast]";
const STACK_TARGET = `${STACK_SCROLL_TARGET},${STACK_STATIC_TARGET}`;
const STACK_UNDER = ':is([data-role="pane"], [data-role="card"], [data-role="overlay"])';
/** Center first so a popup over a pane settles on one hit test instead of nine. */
const STACK_SAMPLE_FRACTIONS: readonly (readonly [number, number])[] = [
  [0.5, 0.5],
  [0.25, 0.25],
  [0.75, 0.75],
];

let cachedHost: HTMLElement | null = null;

const trackedLight = new Map<HTMLElement, () => void>();
let lightHost: HTMLElement | null = null;
let lightObserver: MutationObserver | null = null;

const stackNodes = new Set<HTMLElement>();
const staticStackNodes = new Set<HTMLElement>();
const stackRects = new Map<HTMLElement, string>();
let stackFrame: number | null = null;
let stackFull = false;
let stackListening = false;

function trackLight(node: HTMLElement): void {
  if (trackedLight.has(node)) return;
  trackedLight.set(node, registerLight(node, { prime: true }));
}

function releaseLight(node: HTMLElement): void {
  for (const [candidate, release] of trackedLight) {
    if (candidate !== node && !node.contains(candidate)) continue;
    release();
    trackedLight.delete(candidate);
  }
}

function scanLight(root: HTMLElement): void {
  if (root.matches(LIGHT_TARGET)) trackLight(root);
  for (const node of root.querySelectorAll<HTMLElement>(LIGHT_TARGET)) trackLight(node);
}

function stackSamples(rect: DOMRect): [number, number][] {
  return STACK_SAMPLE_FRACTIONS.map(([fx, fy]): [number, number] => [
    rect.left + rect.width * fx,
    rect.top + rect.height * fy,
  ]);
}

/** One scroll burst paints many nodes at shared coordinates; the raw hit list is reused per point. */
function hitStack(x: number, y: number, cache: Map<string, Element[]>): Element[] {
  const key = `${Math.round(x)},${Math.round(y)}`;
  const cached = cache.get(key);
  if (cached !== undefined) return cached;
  const hits =
    typeof document.elementsFromPoint === "function" ? document.elementsFromPoint(x, y) : [];
  cache.set(key, hits);
  return hits;
}

/** The node's own subtree and the overlay host never count as the surface behind it. */
function overMaterial(
  node: HTMLElement,
  x: number,
  y: number,
  cache: Map<string, Element[]>,
): boolean {
  const host = cachedHost;
  const under = hitStack(x, y, cache).find(
    (element) => !node.contains(element) && (host === null || !host.contains(element)),
  );
  return under !== undefined && under.closest(STACK_UNDER) !== null;
}

function rectKey(rect: DOMRect): string {
  return `${Math.round(rect.left)}:${Math.round(rect.top)}:${Math.round(rect.width)}:${Math.round(rect.height)}`;
}

function forgetStack(node: HTMLElement): void {
  delete node.dataset.stack;
  stackNodes.delete(node);
  staticStackNodes.delete(node);
  stackRects.delete(node);
}

function paintStackMode(node: HTMLElement, cache: Map<string, Element[]>, force: boolean): void {
  if (!node.isConnected) {
    forgetStack(node);
    return;
  }

  const rect = node.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) {
    delete node.dataset.stack;
    stackRects.delete(node);
    return;
  }

  const key = rectKey(rect);
  if (!force && stackRects.get(node) === key) return;
  stackRects.set(node, key);

  if (stackSamples(rect).some(([x, y]) => overMaterial(node, x, y, cache))) {
    node.dataset.stack = "material";
  } else {
    delete node.dataset.stack;
  }
}

function flushStackModes(): void {
  stackFrame = null;
  const full = stackFull;
  stackFull = false;
  const cache = new Map<string, Element[]>();
  for (const node of stackNodes) paintStackMode(node, cache, false);
  if (!full) return;
  for (const node of staticStackNodes) paintStackMode(node, cache, true);
}

function scheduleStackMode(full = false): void {
  if (full) stackFull = true;
  if (stackFrame !== null || (stackNodes.size === 0 && staticStackNodes.size === 0)) return;
  stackFrame = requestAnimationFrame(flushStackModes);
}

const onStackScroll = (): void => {
  if (stackNodes.size === 0) return;
  scheduleStackMode();
};

const onStackResize = (): void => {
  scheduleStackMode(true);
};

function listenStack(): void {
  if (stackListening || typeof window === "undefined") return;
  stackListening = true;
  window.addEventListener("scroll", onStackScroll, { capture: true, passive: true });
  window.addEventListener("resize", onStackResize, { passive: true });
}

function trackStack(node: HTMLElement): void {
  if (node.matches(STACK_STATIC_TARGET)) {
    if (staticStackNodes.has(node)) return;
    staticStackNodes.add(node);
    listenStack();
    scheduleStackMode(true);
    return;
  }
  if (stackNodes.has(node)) return;
  stackNodes.add(node);
  listenStack();
  scheduleStackMode();
}

function releaseStack(node: HTMLElement): void {
  for (const candidate of [...stackNodes, ...staticStackNodes]) {
    if (candidate !== node && !node.contains(candidate)) continue;
    forgetStack(candidate);
  }
}

function scanStack(root: HTMLElement): void {
  if (root.matches(STACK_TARGET)) trackStack(root);
  for (const node of root.querySelectorAll<HTMLElement>(STACK_TARGET)) trackStack(node);
}

/** A portal mounts outside the surface tree, so the host itself signs every overlay up for light. */
function watchLight(host: HTMLElement): void {
  if (lightObserver !== null && lightHost === host) return;
  lightObserver?.disconnect();
  for (const release of trackedLight.values()) release();
  trackedLight.clear();
  for (const node of [...stackNodes, ...staticStackNodes]) delete node.dataset.stack;
  stackNodes.clear();
  staticStackNodes.clear();
  stackRects.clear();

  scanLight(host);
  scanStack(host);
  lightHost = host;
  lightObserver = new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node instanceof HTMLElement) {
          scanLight(node);
          scanStack(node);
        }
      }
      for (const node of record.removedNodes) {
        if (node instanceof HTMLElement) {
          releaseLight(node);
          releaseStack(node);
        }
      }
    }
  });
  lightObserver.observe(host, { childList: true, subtree: true });
}

export function overlayHost(): HTMLElement {
  if (cachedHost !== null && cachedHost.isConnected) {
    watchLight(cachedHost);
    return cachedHost;
  }

  const existing = document.querySelector<HTMLElement>(`#${OVERLAY_HOST_ID}`);
  if (existing !== null) {
    cachedHost = existing;
    watchLight(existing);
    return existing;
  }

  const host = document.createElement("div");
  host.id = OVERLAY_HOST_ID;
  host.className = OVERLAY_HOST_CLASS;
  document.body.append(host);
  cachedHost = host;
  watchLight(host);
  return host;
}
