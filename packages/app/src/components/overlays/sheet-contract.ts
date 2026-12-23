import * as React from "react";

import { isRecord } from "@/core/utils/identity";
import { PRESENCE_SPRING, stepPresenceSpring } from "@/lib/motion/overlay-motion";
import { prefersReducedMotion, REDUCED_MOTION_QUERY } from "@/lib/timing";

export const SHEET_IDS = [
  "menu",
  "nav",
  "margin-mode",
  "leverage",
  "risk",
  "picker-confirm",
  "settings-choice",
  "settings-confirm",
  "wallet-connect",
  "alert",
  "close-limit",
  "cancel-all",
  "unlink",
  "delivery-unlink",
  "coin",
  "calendar-filter",
  "orderbook-row",
  "entry",
  "indicators",
  "tp-sl",
] as const;

export type SheetId = (typeof SHEET_IDS)[number];

/** A sheet's nesting level: a dialog rendered inside one stacks above its popup. */
export const SheetLayerDepthContext = React.createContext(0);

export const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function focusableElements(root: ParentNode | null): HTMLElement[] {
  return root === null ? [] : Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
}

export function trapTabFocus(
  root: ParentNode | null,
  event: KeyboardEvent,
  focusables: readonly HTMLElement[] = focusableElements(root),
): void {
  const first = focusables[0];
  const last = focusables.at(-1);
  if (first === undefined || last === undefined) {
    event.preventDefault();
    return;
  }
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

const OVERLAY_SELECTOR = [
  "dialog-content",
  "dropdown-menu-content",
  "context-menu-content",
  "popover-content",
  "tooltip-content",
]
  .map((slot) => `[data-slot="${slot}"][data-open]`)
  .join(",");

export function isOverlayOpen(): boolean {
  return document.querySelector(OVERLAY_SELECTOR) !== null;
}

const MAIN_SCROLL_ID = "main-content";

export function focusedElement(): HTMLElement | null {
  if (typeof document === "undefined") return null;
  const active = document.activeElement;
  return active instanceof HTMLElement && active !== document.body ? active : null;
}

interface ScrollSnapshot {
  readonly node: HTMLElement;
  readonly overflow: string;
}

let ownerLeases = 0;
let bodyLeases = 0;
let ownerSnapshots: ScrollSnapshot[] = [];
let bodyOverflow = "";
let bodyChanged = false;

function scrollOwners(): HTMLElement[] {
  if (typeof document === "undefined") return [];
  const owners: HTMLElement[] = [];
  const add = (node: HTMLElement | null): void => {
    if (node !== null && !owners.includes(node)) owners.push(node);
  };
  add(document.querySelector<HTMLElement>("[data-mobile-scroll-pushed]"));
  add(document.querySelector<HTMLElement>("[data-mobile-scroll]"));
  add(document.querySelector<HTMLElement>(`#${MAIN_SCROLL_ID}`));
  return owners;
}

function lockOwners(): void {
  for (const node of scrollOwners()) {
    if (ownerSnapshots.some((snapshot) => snapshot.node === node)) continue;
    ownerSnapshots.push({ node, overflow: node.style.overflow });
    node.style.overflow = "hidden";
  }
}

function restoreOverflow(node: HTMLElement, overflow: string): void {
  if (overflow === "hidden" || node.style.overflow !== "hidden") return;
  node.style.overflow = overflow;
}

function unlockOwners(): void {
  const snapshots = ownerSnapshots;
  ownerSnapshots = [];
  for (const snapshot of snapshots) {
    if (snapshot.node.isConnected) restoreOverflow(snapshot.node, snapshot.overflow);
  }
}

export interface ScrollLockOptions {
  readonly body?: boolean;
}

export function lockScroll({ body = false }: ScrollLockOptions = {}): () => void {
  if (typeof document === "undefined") return () => {};
  lockOwners();
  ownerLeases += 1;
  if (body) {
    if (bodyLeases === 0) {
      bodyOverflow = document.body.style.overflow;
      bodyChanged = bodyOverflow !== "hidden";
      document.body.style.overflow = "hidden";
    }
    bodyLeases += 1;
  }

  let released = false;
  return () => {
    if (released) return;
    released = true;
    ownerLeases = Math.max(0, ownerLeases - 1);
    if (ownerLeases === 0) unlockOwners();
    if (!body) return;
    bodyLeases = Math.max(0, bodyLeases - 1);
    if (bodyLeases === 0) {
      if (bodyChanged && document.body.style.overflow === "hidden") {
        document.body.style.overflow = bodyOverflow;
      }
      bodyChanged = false;
    }
  };
}

export function useScrollLock(locked: boolean, { body = false }: ScrollLockOptions = {}): void {
  React.useLayoutEffect(() => {
    if (!locked) return () => {};
    return lockScroll({ body });
  }, [locked, body]);
}

interface SheetLayer {
  readonly node: HTMLElement;
  readonly depth: number;
  readonly onHistoryBack?: (() => boolean) | undefined;
  historyToken: number | null;
}

const sheetLayers: SheetLayer[] = [];

const OVERLAY_HISTORY_KEY = "__0xsignalSheetLayer";
const overlayHistoryTokens: number[] = [];
const nodeHistoryTokens = new WeakMap<HTMLElement, number>();
let nextHistoryToken = 1;
let suppressHistoryPop = false;
let historyListenerBound = false;
let historyReconcileQueued = false;

function hasHistoryApi(): boolean {
  return typeof window !== "undefined" && window.history !== undefined;
}

function pushHistoryToken(token: number): void {
  if (!hasHistoryApi()) return;
  const current: unknown = window.history.state;
  const state = isRecord(current) ? current : {};
  window.history.pushState({ ...state, [OVERLAY_HISTORY_KEY]: token }, "");
  overlayHistoryTokens.push(token);
}

/** The entry the browser sits on now; only that one can be popped without losing a route. */
function isCurrentHistoryEntry(token: number): boolean {
  if (!hasHistoryApi()) return false;
  const current: unknown = window.history.state;
  return isRecord(current) && current[OVERLAY_HISTORY_KEY] === token;
}

/**
 * A programmatic close removed layers but their entries are still in session history. Pop the
 * tail down to the deepest layer that still exists, so the next gesture back is not swallowed.
 * Only the tail can be popped, and only while it is the entry the browser sits on: a release
 * that lost a race to a route push (a nav link inside a sheet) leaves its entry under the new
 * route, where a pop would undo the navigation instead of closing the overlay. Such a token is
 * pruned from the ledger alone. The entry under a landed pop is only readable afterwards, so
 * `handleOverlayPopState` drains the next one.
 */
function reconcileHistory(): void {
  if (!hasHistoryApi() || overlayHistoryTokens.length === 0) return;
  // A dead entry below a live one waits until that live overlay closes, otherwise a rapid
  // close/reopen would pop the entry the new overlay just pushed.
  const released = overlayHistoryTokens.at(-1);
  if (released === undefined) return;
  if (sheetLayers.some((layer) => layer.historyToken === released)) return;
  const current = isCurrentHistoryEntry(released);
  overlayHistoryTokens.pop();
  if (!current) return;
  suppressHistoryPop = true;
  window.history.back();
}

function queueHistoryReconcile(): void {
  if (!hasHistoryApi() || historyReconcileQueued) return;
  historyReconcileQueued = true;
  queueMicrotask(() => {
    historyReconcileQueued = false;
    reconcileHistory();
  });
}

/* The browser already popped the entry; close the layer it belonged to and keep the rest. */
function closeTopLayerFromHistory(): void {
  const token = overlayHistoryTokens.at(-1);
  if (token === undefined) return;
  overlayHistoryTokens.pop();
  const layer = sheetLayers.find((candidate) => candidate.historyToken === token);
  if (layer === undefined) return;
  layer.historyToken = null;
  const closed = layer.onHistoryBack?.() ?? true;
  if (closed) return;
  // A dirty guard cancelled the close: re-arm one entry so back still has something to pop.
  const next = nextHistoryToken++;
  layer.historyToken = next;
  pushHistoryToken(next);
}

function handleOverlayPopState(): void {
  if (suppressHistoryPop) {
    suppressHistoryPop = false;
    queueHistoryReconcile();
    return;
  }
  closeTopLayerFromHistory();
}

function bindHistoryListener(): void {
  if (!hasHistoryApi() || historyListenerBound) return;
  historyListenerBound = true;
  window.addEventListener("popstate", handleOverlayPopState);
}

/*
 * A sheet nested inside another mounts before the sheet that contains it, so registration
 * order alone cannot name the top layer. Depth names it; order only breaks ties between
 * sheets at the same depth, where the later one was opened on top.
 */
export function registerSheetLayer(
  node: HTMLElement,
  depth = 0,
  onHistoryBack?: () => boolean,
): () => void {
  if (sheetLayers.some((layer) => layer.node === node)) return () => {};
  let historyToken: number | null = null;
  if (hasHistoryApi()) {
    const existing = nodeHistoryTokens.get(node);
    if (existing !== undefined && overlayHistoryTokens.includes(existing)) {
      // StrictMode detaches and reattaches the same node: reuse its entry instead of stacking.
      historyToken = existing;
    } else {
      historyToken = nextHistoryToken++;
      nodeHistoryTokens.set(node, historyToken);
      bindHistoryListener();
      pushHistoryToken(historyToken);
    }
  }
  const layer: SheetLayer = { node, depth, onHistoryBack, historyToken };
  sheetLayers.push(layer);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const index = sheetLayers.findIndex((candidate) => candidate.node === node);
    if (index !== -1) sheetLayers.splice(index, 1);
    if (layer.historyToken !== null) {
      layer.historyToken = null;
      queueHistoryReconcile();
    }
  };
}

function topSheetLayer(): HTMLElement | null {
  let top: SheetLayer | null = null;
  for (const layer of sheetLayers) {
    if (top === null || layer.depth >= top.depth) top = layer;
  }
  return top === null ? null : top.node;
}

export function isTopSheetLayer(node: HTMLElement | null): boolean {
  return node !== null && topSheetLayer() === node;
}

export interface SheetFormDirty {
  readonly markDirty: () => void;
  readonly shouldBlockClose: () => boolean;
}

/**
 * Prefill never reads as dirty: only a real form event inside the sheet calls `markDirty`.
 * `active` resets the flag when the sheet leaves, so a reopen starts clean.
 */
export function useSheetFormDirty(active: boolean): SheetFormDirty {
  const dirtyRef = React.useRef(false);
  React.useEffect(() => {
    if (active) return;
    dirtyRef.current = false;
  }, [active]);
  const markDirty = React.useCallback((): void => {
    dirtyRef.current = true;
  }, []);
  const shouldBlockClose = React.useCallback((): boolean => dirtyRef.current, []);
  return React.useMemo(() => ({ markDirty, shouldBlockClose }), [markDirty, shouldBlockClose]);
}

const DISCARD_CONFIRM = "Discard your changes?";

/** The app's existing confirm affordance; absent outside a browser, where trapping would be worse. */
export function confirmSheetDiscard(): boolean {
  if (typeof window === "undefined" || typeof window.confirm !== "function") return true;
  return window.confirm(DISCARD_CONFIRM);
}

export interface SheetDismissalOptions {
  readonly active: boolean;
  readonly rootRef: React.RefObject<HTMLElement | null>;
  readonly onDismiss: () => void;
  readonly dismissible?: boolean;
  readonly trapFocus?: boolean;
  readonly blocked?: () => boolean;
}

export function useSheetDismissal({
  active,
  rootRef,
  onDismiss,
  dismissible = true,
  trapFocus = false,
  blocked,
}: SheetDismissalOptions): void {
  const latest = React.useRef({ onDismiss, dismissible, trapFocus, blocked });
  React.useEffect(() => {
    latest.current = { onDismiss, dismissible, trapFocus, blocked };
  });

  React.useEffect(() => {
    if (!active) return () => {};
    let focusables: readonly HTMLElement[] | null = null;
    let cachedRoot: HTMLElement | null = null;
    let observer: MutationObserver | null = null;
    const observedRoot = rootRef.current;
    if (observedRoot !== null && typeof MutationObserver === "function") {
      observer = new MutationObserver(() => {
        focusables = null;
      });
      observer.observe(observedRoot, { childList: true, subtree: true, attributes: true });
    }
    const handleKeyDown = (event: KeyboardEvent): void => {
      const root = rootRef.current;
      if (root === null || event.defaultPrevented) return;
      const options = latest.current;
      if (event.key === "Escape") {
        if (!isTopSheetLayer(root) || options.blocked?.() === true) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        if (options.dismissible) options.onDismiss();
        return;
      }
      if (event.key !== "Tab" || !options.trapFocus || !isTopSheetLayer(root)) return;
      if (focusables === null || cachedRoot !== root) {
        cachedRoot = root;
        focusables = focusableElements(root);
      }
      trapTabFocus(root, event, focusables);
    };
    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      observer?.disconnect();
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [active, rootRef]);
}

export interface SheetFocusReturn {
  readonly attach: (node: HTMLElement, fallback?: HTMLElement | null) => () => void;
  readonly capture: (fallback?: HTMLElement | null) => void;
  readonly release: () => void;
}

export function useSheetFocusReturn(): SheetFocusReturn {
  const openerRef = React.useRef<HTMLElement | null>(null);

  const capture = React.useCallback((fallback: HTMLElement | null = null): void => {
    if (openerRef.current !== null) return;
    openerRef.current = focusedElement() ?? fallback;
  }, []);

  const release = React.useCallback((): void => {
    const opener = openerRef.current;
    openerRef.current = null;
    if (opener?.isConnected === true) opener.focus();
  }, []);

  const attach = React.useCallback(
    (node: HTMLElement, fallback: HTMLElement | null = null): (() => void) => {
      if (node.isConnected) capture(fallback);
      return release;
    },
    [capture, release],
  );

  return React.useMemo(() => ({ attach, capture, release }), [attach, capture, release]);
}

interface SheetSpring {
  value: number;
  velocity: number;
  target: number;
  travel: boolean;
  fade: number;
  frame: number;
  last: number;
}

export interface SheetPresence {
  readonly mounted: boolean;
  readonly attachSheet: (node: HTMLElement | null) => void;
  readonly attachScrim: (node: HTMLElement | null) => void;
}

let reducedMotionMatches = false;
let reducedMotionQuery: MediaQueryList | null = null;
const reducedMotionSubscribers = new Set<() => void>();

function syncReducedMotion(): void {
  const next = reducedMotionQuery === null ? prefersReducedMotion() : reducedMotionQuery.matches;
  if (next === reducedMotionMatches) return;
  reducedMotionMatches = next;
  for (const notify of reducedMotionSubscribers) notify();
}

function subscribeReducedMotion(onStoreChange: () => void): () => void {
  reducedMotionSubscribers.add(onStoreChange);
  if (reducedMotionSubscribers.size === 1) {
    reducedMotionQuery = null;
    if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
      reducedMotionQuery = window.matchMedia(REDUCED_MOTION_QUERY);
      reducedMotionMatches = reducedMotionQuery.matches;
      reducedMotionQuery.addEventListener("change", syncReducedMotion);
    } else {
      reducedMotionMatches = false;
    }
  }
  return () => {
    reducedMotionSubscribers.delete(onStoreChange);
    if (reducedMotionSubscribers.size > 0) return;
    const query = reducedMotionQuery;
    reducedMotionQuery = null;
    query?.removeEventListener("change", syncReducedMotion);
  };
}

function reducedMotionSnapshot(): boolean {
  return reducedMotionSubscribers.size > 0 ? reducedMotionMatches : prefersReducedMotion();
}

export function usePrefersReducedMotion(): boolean {
  return React.useSyncExternalStore(subscribeReducedMotion, reducedMotionSnapshot, () => false);
}

function paintSheetFade(sheet: HTMLElement | null, motion: SheetSpring): void {
  if (sheet === null) return;
  const visible = motion.target === 1 ? 1 : 0;
  if (motion.fade === visible) return;
  motion.fade = visible;
  const millis = Math.round(
    (motion.travel ? PRESENCE_SPRING.response : PRESENCE_SPRING.reducedResponse) * 1000,
  );
  sheet.style.transition = `opacity ${millis}ms linear`;
  sheet.style.opacity = String(visible);
}

function paintMotion(
  sheet: HTMLElement | null,
  scrim: HTMLElement | null,
  spring: SheetSpring,
): void {
  if (sheet !== null) {
    if (spring.travel && spring.value > 0 && spring.value < 1) {
      sheet.style.transform =
        `translateY(calc(var(--sheet-lift, 0.5rem) * ${(1 - spring.value).toFixed(4)})) ` +
        `scale(${(0.96 + 0.04 * spring.value).toFixed(4)})`;
    } else {
      sheet.style.removeProperty("transform");
    }
  }
  if (scrim === null) return;
  if (spring.value >= 1) {
    scrim.style.removeProperty("opacity");
    return;
  }
  scrim.style.opacity = String(Math.max(spring.value, 0));
}

/**
 * The single exit owner for a portal sheet: a spring paints the surface and keeps it mounted
 * until it rests at zero, so a reopen mid-exit reverses from the value already on screen.
 */
export function useSheetPresence(open: boolean): SheetPresence {
  const [mounted, setMounted] = React.useState(open);
  if (open && !mounted) setMounted(true);
  const sheetRef = React.useRef<HTMLElement | null>(null);
  const scrimRef = React.useRef<HTMLElement | null>(null);
  const spring = React.useRef<SheetSpring>({
    value: 0,
    velocity: 0,
    target: open ? 1 : 0,
    travel: false,
    fade: 0,
    frame: 0,
    last: 0,
  });

  const paint = React.useCallback((): void => {
    paintMotion(sheetRef.current, scrimRef.current, spring.current);
  }, []);

  const advance = React.useCallback(
    function frame(now: number): void {
      const motion = spring.current;
      motion.frame = 0;
      const sampled = motion.last === 0 ? 0 : (now - motion.last) / 1000;
      motion.last = now;
      const elapsed = sampled > 0 ? Math.min(sampled, PRESENCE_SPRING.maxStep) : 1 / 60;
      stepPresenceSpring(motion, motion.target, motion.travel, elapsed);
      paintSheetFade(sheetRef.current, motion);
      paint();
      const resting =
        Math.abs(motion.target - motion.value) <= PRESENCE_SPRING.restDistance &&
        Math.abs(motion.velocity) <= PRESENCE_SPRING.restVelocity;
      if (!resting) {
        motion.frame = requestAnimationFrame(frame);
        return;
      }
      motion.value = motion.target;
      motion.velocity = 0;
      motion.last = 0;
      paint();
      if (motion.target === 0) setMounted(false);
    },
    [paint],
  );

  const resume = React.useCallback((): void => {
    const motion = spring.current;
    if (sheetRef.current === null || motion.frame !== 0 || motion.value === motion.target) return;
    motion.last = 0;
    motion.frame = requestAnimationFrame(advance);
  }, [advance]);

  const attachSheet = React.useCallback(
    (node: HTMLElement | null): void => {
      sheetRef.current = node;
      if (node === null) return;
      const motion = spring.current;
      const visible = motion.value >= 1;
      motion.fade = visible ? 1 : 0;
      node.style.opacity = visible ? "1" : "0";
      paint();
      resume();
    },
    [paint, resume],
  );

  const attachScrim = React.useCallback(
    (node: HTMLElement | null): void => {
      scrimRef.current = node;
      if (node === null) return;
      paint();
    },
    [paint],
  );

  React.useEffect(() => {
    const motion = spring.current;
    motion.target = open ? 1 : 0;
    motion.travel = !prefersReducedMotion();
    resume();
  }, [open, resume]);

  React.useEffect(
    () => () => {
      const motion = spring.current;
      if (motion.frame !== 0) cancelAnimationFrame(motion.frame);
      motion.frame = 0;
    },
    [],
  );

  return React.useMemo(
    () => ({ mounted, attachSheet, attachScrim }),
    [mounted, attachSheet, attachScrim],
  );
}

let keyboardInset = 0;
let keyboardInsetViewport: VisualViewport | null = null;
const keyboardInsetSubscribers = new Set<() => void>();

function measureKeyboardInset(): number {
  if (typeof window === "undefined") return 0;
  const viewport = window.visualViewport;
  if (!viewport) return 0;
  const overlap = window.innerHeight - (viewport.offsetTop + viewport.height);
  return overlap > 0 ? Math.round(overlap) : 0;
}

function syncKeyboardInset(): void {
  const next = measureKeyboardInset();
  if (next === keyboardInset) return;
  keyboardInset = next;
  for (const notify of keyboardInsetSubscribers) notify();
}

function subscribeKeyboardInset(onStoreChange: () => void): () => void {
  keyboardInsetSubscribers.add(onStoreChange);
  if (keyboardInsetSubscribers.size === 1) {
    keyboardInset = measureKeyboardInset();
    if (typeof window !== "undefined") {
      const viewport = window.visualViewport;
      if (viewport) {
        keyboardInsetViewport = viewport;
        viewport.addEventListener("resize", syncKeyboardInset);
        viewport.addEventListener("scroll", syncKeyboardInset);
      }
    }
  }
  return () => {
    keyboardInsetSubscribers.delete(onStoreChange);
    if (keyboardInsetSubscribers.size > 0) return;
    const viewport = keyboardInsetViewport;
    keyboardInsetViewport = null;
    keyboardInset = 0;
    viewport?.removeEventListener("resize", syncKeyboardInset);
    viewport?.removeEventListener("scroll", syncKeyboardInset);
  };
}

function keyboardInsetSnapshot(): number {
  return keyboardInsetSubscribers.size > 0 ? keyboardInset : measureKeyboardInset();
}

/**
 * Layout-viewport overlap with the visual viewport, i.e. the part a keyboard covers. Engines
 * that resize the layout viewport (`interactive-widget=resizes-content`) report zero here.
 */
export function useKeyboardInset(): number {
  return React.useSyncExternalStore(subscribeKeyboardInset, keyboardInsetSnapshot, () => 0);
}
