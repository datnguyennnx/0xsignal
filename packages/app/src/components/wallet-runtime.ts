type WalletRuntimeLoader = () => Promise<unknown>;

interface IdleWindow {
  requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
  cancelIdleCallback?: (handle: number) => void;
}

const IDLE_DELAY_MS = 1200;
const IDLE_TIMEOUT_MS = 500;

let walletRuntimeRequested = false;
let walletRuntimePreloader: WalletRuntimeLoader | null = null;
const walletRuntimeListeners = new Set<() => void>();

export function scheduleIdlePrewarm(run: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  let cancelIdle: (() => void) | null = null;
  const timer = setTimeout(() => {
    const idleWindow = window as IdleWindow;
    if (typeof idleWindow.requestIdleCallback !== "function") {
      run();
      return;
    }
    const handle = idleWindow.requestIdleCallback(run, { timeout: IDLE_TIMEOUT_MS });
    cancelIdle = () => {
      idleWindow.cancelIdleCallback?.(handle);
    };
  }, IDLE_DELAY_MS);
  return () => {
    clearTimeout(timer);
    cancelIdle?.();
  };
}

export function registerWalletRuntimePreloader(loader: WalletRuntimeLoader): void {
  walletRuntimePreloader = loader;
}

export function preloadWalletRuntime(): void {
  if (walletRuntimePreloader === null) return;
  void walletRuntimePreloader().catch(() => null);
}

export function requestWalletRuntime(): void {
  if (walletRuntimeRequested) return;
  walletRuntimeRequested = true;
  preloadWalletRuntime();
  for (const listener of walletRuntimeListeners) listener();
}

export function subscribeWalletRuntime(listener: () => void): () => void {
  walletRuntimeListeners.add(listener);
  return () => {
    walletRuntimeListeners.delete(listener);
  };
}

export function walletRuntimeSnapshot(): boolean {
  return walletRuntimeRequested;
}
