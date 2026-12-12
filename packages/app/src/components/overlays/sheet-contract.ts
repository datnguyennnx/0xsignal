import * as React from "react";

export const SHEET_IDS = [
  "menu",
  "nav",
  "margin-mode",
  "leverage",
  "risk",
  "settings-picker",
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
] as const;

export type SheetId = (typeof SHEET_IDS)[number];

export const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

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

function focusedElement(): HTMLElement | null {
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

function unlockOwners(): void {
  const snapshots = ownerSnapshots;
  ownerSnapshots = [];
  for (const snapshot of snapshots) {
    if (snapshot.node.isConnected) snapshot.node.style.overflow = snapshot.overflow;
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
    if (bodyLeases === 0) document.body.style.overflow = bodyOverflow;
  };
}

export function useScrollLock(locked: boolean, { body = false }: ScrollLockOptions = {}): void {
  React.useEffect(() => {
    if (!locked) return () => {};
    return lockScroll({ body });
  }, [locked, body]);
}

const sheetLayers: HTMLElement[] = [];

export function registerSheetLayer(node: HTMLElement): () => void {
  if (!sheetLayers.includes(node)) sheetLayers.push(node);
  return () => {
    const index = sheetLayers.indexOf(node);
    if (index !== -1) sheetLayers.splice(index, 1);
  };
}

export function isTopSheetLayer(node: HTMLElement | null): boolean {
  return node !== null && sheetLayers.at(-1) === node;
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
      const focusables = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
      const first = focusables[0];
      const last = focusables.at(-1);
      if (first === undefined || last === undefined) {
        event.preventDefault();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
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

const SHEET_EXIT_MS = 140;

export interface SheetExit {
  readonly closing: boolean;
  readonly requestClose: () => void;
  readonly cancelClose: () => void;
  readonly closeNow: () => void;
}

export function useSheetExit(onExit: () => void): SheetExit {
  const [closing, setClosing] = React.useState(false);
  const exitRef = React.useRef(onExit);
  React.useEffect(() => {
    exitRef.current = onExit;
  });

  React.useEffect(() => {
    if (!closing) return () => {};
    const timer = window.setTimeout(() => {
      setClosing(false);
      exitRef.current();
    }, SHEET_EXIT_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [closing]);

  const requestClose = React.useCallback((): void => {
    setClosing(true);
  }, []);
  const cancelClose = React.useCallback((): void => {
    setClosing(false);
  }, []);
  const closeNow = React.useCallback((): void => {
    setClosing(false);
    exitRef.current();
  }, []);

  return { closing, requestClose, cancelClose, closeNow };
}
