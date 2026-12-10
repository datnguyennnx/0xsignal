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
const LIGHT_TARGET = "[data-material]";
const STACK_TARGET = [
  '[data-slot="dialog-content"]',
  '[data-slot="dropdown-menu-content"]',
  '[data-slot="popover-content"]',
  '[data-slot="tooltip-content"]',
  "[data-sonner-toast]",
].join(",");
const STACK_UNDER = ':is([data-role="pane"], [data-role="card"], [data-role="overlay"])';
const STACK_INSET = 8;

let cachedHost: HTMLElement | null = null;

const trackedLight = new Map<HTMLElement, () => void>();
let lightHost: HTMLElement | null = null;
let lightObserver: MutationObserver | null = null;

const stackNodes = new Set<HTMLElement>();
let stackFrame: number | null = null;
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

function stackSamples(node: HTMLElement): [number, number][] {
  const rect = node.getBoundingClientRect();
  const insetX = Math.min(STACK_INSET, rect.width / 4);
  const insetY = Math.min(STACK_INSET, rect.height / 4);
  const xs = [rect.left + insetX, rect.left + rect.width / 2, rect.right - insetX];
  const ys = [rect.top + insetY, rect.top + rect.height / 2, rect.bottom - insetY];
  return ys.flatMap((y) => xs.map((x): [number, number] => [x, y]));
}

function underlayAt(node: HTMLElement, x: number, y: number): Element | null {
  const host = cachedHost;
  return (
    document
      .elementsFromPoint(x, y)
      .find((element) => !node.contains(element) && (host === null || !host.contains(element))) ??
    null
  );
}

function paintStackMode(node: HTMLElement): void {
  if (!node.isConnected) {
    stackNodes.delete(node);
    return;
  }

  const { width, height } = node.getBoundingClientRect();
  const onMaterial =
    width > 0 &&
    height > 0 &&
    typeof document.elementsFromPoint === "function" &&
    stackSamples(node).some(([x, y]) => underlayAt(node, x, y)?.closest(STACK_UNDER) != null);

  if (onMaterial) node.dataset.stack = "material";
  else delete node.dataset.stack;
}

function flushStackModes(): void {
  stackFrame = null;
  for (const node of stackNodes) paintStackMode(node);
}

function scheduleStackMode(): void {
  if (stackFrame !== null || stackNodes.size === 0) return;
  stackFrame = requestAnimationFrame(flushStackModes);
}

function listenStack(): void {
  if (stackListening || typeof window === "undefined") return;
  stackListening = true;
  window.addEventListener("scroll", scheduleStackMode, { capture: true, passive: true });
  window.addEventListener("resize", scheduleStackMode, { passive: true });
}

function trackStack(node: HTMLElement): void {
  if (stackNodes.has(node)) return;
  stackNodes.add(node);
  listenStack();
  scheduleStackMode();
}

function releaseStack(node: HTMLElement): void {
  for (const candidate of stackNodes) {
    if (candidate !== node && !node.contains(candidate)) continue;
    delete candidate.dataset.stack;
    stackNodes.delete(candidate);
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
  for (const node of stackNodes) delete node.dataset.stack;
  stackNodes.clear();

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
