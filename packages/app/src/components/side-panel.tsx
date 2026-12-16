import * as React from "react";
import { cn } from "cn";

import { getIsSheetSnapshot, subscribeIsSheet } from "@/components/side-panel-sheet-store";
import { isOverlayOpen } from "@/components/ui/dialog-state";
import {
  SidePanelScrim,
  SidePanelSheet,
  SidePanelSurface,
} from "@/components/side-panel-region-parts";
import { readRootToken } from "@/lib/css-tokens";
import type {
  PanelComponentProps,
  PanelHeader,
  SidePanelDescriptor,
  SidePanelRegistry,
} from "@/components/side-panel-types";

export type {
  PanelComponentProps,
  SidePanelDescriptor,
  SidePanelRegistry,
} from "@/components/side-panel-types";

interface SidePanelContextValue {
  descriptor: SidePanelDescriptor | null;
  isOpen: boolean;
  close: () => void;
  registry: SidePanelRegistry;
}

interface SidePanelProviderProps {
  registry: SidePanelRegistry;
  descriptor: SidePanelDescriptor | null;
  onClose: () => void;
  children: React.ReactNode;
}

interface SidePanelRegionProps {
  id?: string;
  title?: React.ReactNode;
  className?: string;
}

const SidePanelContext = React.createContext<SidePanelContextValue | null>(null);

const PanelHeaderContext = React.createContext<((header: PanelHeader | null) => void) | null>(null);

const DEFAULT_REGION_ID = "side-panel-region";
const DEFAULT_PANEL_LABEL = "Side panel";

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const CLOSE_CONTROL_SELECTOR = "[data-side-panel-close]";

interface FocusContainmentOptions {
  active: boolean;
  trapFocus: boolean;
  onDismiss: () => void;
}

/** Focus trap, inert shell, Escape and opener restore: the panel's only accessibility stack. */
function useFocusContainment<T extends HTMLElement>(
  regionRef: React.RefObject<T | null>,
  { active, trapFocus, onDismiss }: FocusContainmentOptions,
) {
  const dismissRef = React.useRef(onDismiss);
  React.useEffect(() => {
    dismissRef.current = onDismiss;
  }, [onDismiss]);

  React.useEffect(() => {
    if (!active) return () => {};
    const region = regionRef.current;
    const opener =
      document.activeElement instanceof HTMLElement && document.activeElement !== document.body
        ? document.activeElement
        : null;
    const shell = trapFocus ? document.querySelector<HTMLElement>("[data-shell-content]") : null;
    shell?.setAttribute("inert", "");

    const focusable = () =>
      region === null ? [] : Array.from(region.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));

    const nonCloseFocusable = () =>
      focusable().find((item) => !item.matches(CLOSE_CONTROL_SELECTOR));

    const initialTarget = nonCloseFocusable() ?? region;
    initialTarget?.focus();

    let observer: MutationObserver | null = null;
    if (region !== null && document.activeElement === region) {
      const regionNode = region;
      observer = new MutationObserver(() => {
        if (document.activeElement !== regionNode) return;
        const next = nonCloseFocusable();
        if (next === undefined) return;
        next.focus();
        observer?.disconnect();
      });
      observer.observe(regionNode, { childList: true, subtree: true });
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        if (isOverlayOpen()) return;
        event.preventDefault();
        dismissRef.current();
        return;
      }
      if (!trapFocus || event.key !== "Tab") return;
      const items = focusable();
      const first = items[0];
      const last = items.at(-1);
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
    };

    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      observer?.disconnect();
      document.removeEventListener("keydown", handleKeyDown, true);
      shell?.removeAttribute("inert");
      if (opener?.isConnected === true) opener.focus();
    };
  }, [active, trapFocus, regionRef]);
}

export function usePanelHeader(title: string, meta?: string): boolean {
  const setHeader = React.useContext(PanelHeaderContext);
  React.useLayoutEffect(() => {
    if (setHeader === null) return () => {};
    setHeader(meta === undefined ? { title } : { title, meta });
    return () => {
      setHeader(null);
    };
  }, [setHeader, title, meta]);
  return setHeader !== null;
}

function useIsSheet() {
  return React.useSyncExternalStore(subscribeIsSheet, getIsSheetSnapshot, () => false);
}

const FALLBACK_PANEL_EXIT_MS = 120;

function panelExitMs(): number {
  const token = readRootToken("--dur-fast");
  const parsed = token.endsWith("ms") ? Number(token.slice(0, -2)) : Number.NaN;
  return Number.isFinite(parsed) ? parsed : FALLBACK_PANEL_EXIT_MS;
}

function usePanelPresence(open: boolean): boolean {
  const [present, setPresent] = React.useState(open);

  if (open && !present) setPresent(true);

  React.useEffect(() => {
    if (open) return () => {};
    const timer = window.setTimeout(() => {
      setPresent(false);
    }, panelExitMs());
    return () => {
      window.clearTimeout(timer);
    };
  }, [open]);

  return present;
}

const REGION_CLASS =
  "flex shrink-0 self-start overflow-hidden transition-[opacity,translate] duration-(--dur-fast) ease-out";

const REGION_INLINE_CLASS = "sticky top-0";
const REGION_SHEET_CLASS = "fixed inset-x-0 bottom-0 z-(--z-side-panel) max-h-[85dvh] min-w-0";

const REGION_INLINE_OPEN_CLASS = "h-dvh p-(--app-page-pad) opacity-100";
const REGION_SHEET_OPEN_CLASS = "translate-y-0 opacity-100";

/* Desktop removes the closed panel from flow; the sheet keeps its box and slides out. */
const REGION_INLINE_CLOSED_CLASS = "hidden";
const REGION_SHEET_CLOSED_CLASS = "pointer-events-none translate-y-full opacity-0";

function SidePanelProvider({ registry, descriptor, onClose, children }: SidePanelProviderProps) {
  const value = React.useMemo<SidePanelContextValue>(
    () => ({ descriptor, isOpen: descriptor !== null, close: onClose, registry }),
    [descriptor, onClose, registry],
  );

  return <SidePanelContext.Provider value={value}>{children}</SidePanelContext.Provider>;
}

const MISSING_SIDE_PANEL_PROVIDER = "Side panel components must render inside a SidePanelProvider";

function useSidePanel(): SidePanelContextValue {
  const context = React.useContext(SidePanelContext);
  if (context !== null) return context;
  if (import.meta.env.DEV) throw new Error(MISSING_SIDE_PANEL_PROVIDER);
  return {
    descriptor: null,
    isOpen: false,
    close: () => {},
    registry: {},
  };
}

const REGION_POSITION_CLASS: Record<"inline" | "sheet", string> = {
  inline: REGION_INLINE_CLASS,
  sheet: REGION_SHEET_CLASS,
};

const REGION_VISIBILITY_CLASS: Record<"inline" | "sheet", Record<"open" | "closed", string>> = {
  inline: { open: REGION_INLINE_OPEN_CLASS, closed: REGION_INLINE_CLOSED_CLASS },
  sheet: { open: REGION_SHEET_OPEN_CLASS, closed: REGION_SHEET_CLOSED_CLASS },
};

interface RegionPresentation {
  layout: "inline" | "sheet";
  className: string;
}

const REGION_HOSTED_CLASS = "contents";

/** Layout and visibility classes flip together with the sheet breakpoint; a hosted sheet owns its own box. */
function regionPresentation(
  isSheet: boolean,
  isOpen: boolean,
  sheetHosted: boolean,
): RegionPresentation {
  const layout = isSheet ? "sheet" : "inline";
  const visibility = isOpen ? "open" : "closed";
  const regionClass = cn(
    REGION_CLASS,
    REGION_POSITION_CLASS[layout],
    REGION_VISIBILITY_CLASS[layout][visibility],
  );
  return { layout, className: sheetHosted ? REGION_HOSTED_CLASS : regionClass };
}

interface PanelContentOptions {
  descriptor: SidePanelDescriptor | null;
  registry: SidePanelRegistry;
  present: boolean;
  isSheet: boolean;
  isOpen: boolean;
  title: React.ReactNode;
  header: PanelHeader | null;
}

interface PanelContent {
  modal: boolean;
  visibleDescriptor: SidePanelDescriptor | null;
  Comp: React.ComponentType<PanelComponentProps> | undefined;
  sheetHosted: boolean;
  resolvedTitle: React.ReactNode;
  label: string;
  sheetTitle: React.ReactNode;
}

/**
 * The last descriptor outlives `isOpen` so the closing panel keeps painting its content for the
 * exit beat; that resolve owns the render-phase reconcile and the title chain it feeds.
 */
function usePanelContent({
  descriptor,
  registry,
  present,
  isSheet,
  isOpen,
  title,
  header,
}: PanelContentOptions): PanelContent {
  const [lastDescriptor, setLastDescriptor] = React.useState(descriptor);

  if (descriptor !== null && descriptor !== lastDescriptor) setLastDescriptor(descriptor);

  const visibleDescriptor = descriptor ?? (present ? lastDescriptor : null);
  const entry = visibleDescriptor === null ? undefined : registry[visibleDescriptor.kind];
  const resolvedTitle = title ?? entry?.title;
  const label =
    header?.title ?? (typeof resolvedTitle === "string" ? resolvedTitle : DEFAULT_PANEL_LABEL);

  return {
    modal: isOpen && isSheet,
    visibleDescriptor,
    Comp: entry?.component,
    sheetHosted: isSheet && entry?.mobilePresentation === "sheet",
    resolvedTitle,
    label,
    sheetTitle: header?.title ?? resolvedTitle ?? label,
  };
}

function SidePanelRegion({ id = DEFAULT_REGION_ID, title, className }: SidePanelRegionProps) {
  const { descriptor, isOpen, close, registry } = useSidePanel();
  const isSheet = useIsSheet();
  const present = usePanelPresence(isOpen);
  const regionRef = React.useRef<HTMLDivElement>(null);
  const [header, setHeader] = React.useState<PanelHeader | null>(null);
  const { modal, visibleDescriptor, Comp, sheetHosted, resolvedTitle, label, sheetTitle } =
    usePanelContent({ descriptor, registry, present, isSheet, isOpen, title, header });
  const presentation = regionPresentation(isSheet, isOpen, sheetHosted);

  useFocusContainment(regionRef, {
    active: isOpen && !sheetHosted,
    trapFocus: isSheet && !sheetHosted,
    onDismiss: close,
  });

  const handleSheetOpenChange = React.useCallback(
    (next: boolean): void => {
      if (!next) close();
    },
    [close],
  );

  return (
    <>
      {!sheetHosted && <SidePanelScrim open={isOpen} present={present} onClose={close} />}
      <div
        id={id}
        ref={regionRef}
        tabIndex={-1}
        aria-hidden={!isOpen}
        data-slot="side-panel-region"
        data-layout={presentation.layout}
        className={presentation.className}
      >
        {present && visibleDescriptor && Comp && (
          <PanelHeaderContext.Provider value={setHeader}>
            {sheetHosted ? (
              <SidePanelSheet
                open={isOpen}
                onOpenChange={handleSheetOpenChange}
                Comp={Comp}
                id={visibleDescriptor.id}
                title={sheetTitle}
                meta={header?.meta}
                className={className}
              />
            ) : (
              <SidePanelSurface
                isSheet={isSheet}
                modal={modal}
                label={label}
                className={className}
                Comp={Comp}
                id={visibleDescriptor.id}
                title={resolvedTitle}
                header={header}
                onClose={close}
              />
            )}
          </PanelHeaderContext.Provider>
        )}
      </div>
    </>
  );
}

export { SidePanelProvider, SidePanelRegion, useSidePanel };
