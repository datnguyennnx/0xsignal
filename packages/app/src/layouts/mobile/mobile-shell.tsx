import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

import { MobileBottomNav } from "./mobile-bottom-nav";

// MainLayout owns the `data-shell="mobile"` wrapper and main class; this module supplies the chrome state and nav slot.
export const MOBILE_MAIN_CLASS =
  "flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overscroll-contain px-(--app-page-pad) pt-[max(0.75rem,env(safe-area-inset-top))] pb-(--mobile-nav-h)";

export const MOBILE_MAIN_FULLSCREEN_CLASS =
  "flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overscroll-contain px-(--app-page-pad) pt-[max(0.75rem,env(safe-area-inset-top))] pb-[env(safe-area-inset-bottom)]";

interface MobileChrome {
  readonly hidden: boolean;
  readonly setHidden: (hidden: boolean) => void;
}

const noop = (): void => undefined;

const DEFAULT_CHROME: MobileChrome = { hidden: false, setHidden: noop };

const MobileChromeContext = createContext<MobileChrome>(DEFAULT_CHROME);

export function MobileChromeProvider({ children }: { readonly children?: ReactNode }) {
  const [hidden, setHidden] = useState(false);
  const value = useMemo<MobileChrome>(() => ({ hidden, setHidden }), [hidden]);
  return <MobileChromeContext.Provider value={value}>{children}</MobileChromeContext.Provider>;
}

export function useMobileChrome(): MobileChrome {
  return useContext(MobileChromeContext);
}

export function MobileNavSlot() {
  const { hidden } = useMobileChrome();
  return <MobileBottomNav hidden={hidden} />;
}
