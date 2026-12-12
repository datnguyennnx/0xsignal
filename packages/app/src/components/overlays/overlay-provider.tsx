import * as React from "react";

import { createOverlayStack, type OverlayStack } from "./overlay-stack";
import type { OverlayEntry } from "./overlay-types";
import { useScrollLock, useSheetFocusReturn } from "./sheet-contract";

export interface OverlayApi {
  readonly entries: readonly OverlayEntry[];
  readonly open: (entry: OverlayEntry) => string;
  readonly close: (id: string) => void;
  readonly closeTop: () => void;
}

const OverlayContext = React.createContext<OverlayApi | null>(null);

function useOpenerFocusReturn(locked: boolean): void {
  const focusReturn = useSheetFocusReturn();
  React.useEffect(() => {
    if (!locked) return () => {};
    focusReturn.capture();
    return focusReturn.release;
  }, [locked, focusReturn]);
}

export function OverlayProvider({ children }: { children: React.ReactNode }) {
  const [stack] = React.useState<OverlayStack>(createOverlayStack);
  const subscribe = React.useCallback((listener: () => void) => stack.subscribe(listener), [stack]);
  const getSnapshot = React.useCallback(() => stack.getSnapshot(), [stack]);
  const entries = React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const locked = entries.length > 0;

  useScrollLock(locked, { body: true });
  useOpenerFocusReturn(locked);

  const api = React.useMemo<OverlayApi>(
    () => ({
      entries,
      open: (entry) => stack.open(entry),
      close: (id) => {
        stack.close(id);
      },
      closeTop: () => {
        stack.closeTop();
      },
    }),
    [entries, stack],
  );

  return <OverlayContext.Provider value={api}>{children}</OverlayContext.Provider>;
}

export function useOverlay(): OverlayApi {
  const api = React.useContext(OverlayContext);
  if (api === null) throw new Error("useOverlay must be used within an OverlayProvider");
  return api;
}
