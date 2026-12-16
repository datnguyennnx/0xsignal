import {
  Component,
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ComponentType,
  type CSSProperties,
  type ReactNode,
} from "react";

import { Skeleton, SkeletonText } from "@/components/ui/skeleton";
import {
  registerWalletRuntimePreloader,
  requestWalletRuntime,
  scheduleIdlePrewarm,
  subscribeWalletRuntime,
  walletRuntimeSnapshot,
} from "@/components/wallet-runtime";
import { ADDRESS_PATTERN } from "@/core/utils/address";
import { hasWalletSession } from "@/lib/wallet-session";

type WalletAddress = `0x${string}`;

/** Wallet state exposed without importing wagmi outside the lazy boundary. */
export interface WalletConnection {
  address: WalletAddress | undefined;
  chainId: number | undefined;
  isConnected: boolean;
  disconnect: () => void;
}

const isWalletAddress = (value: unknown): value is WalletAddress =>
  typeof value === "string" && ADDRESS_PATTERN.test(value);

const NO_CONNECTION: WalletConnection = {
  address: undefined,
  chainId: undefined,
  isConnected: false,
  disconnect: () => {},
};

const WalletConnectionContext = createContext<WalletConnection>(NO_CONNECTION);

const WagmiMountedContext = createContext(false);

const WalletRuntimeScope = createContext(false);

/** The persisted shape wagmi's own storage middleware writes under `wagmi.store`. */
interface PersistedWalletState {
  state?: {
    current?: string | null;
    connections?: { value?: Array<[string, { accounts?: string[] }]> };
  };
}

function isWalletStore(value: unknown): value is PersistedWalletState {
  return typeof value === "object" && value !== null;
}

/**
 * The connection wagmi itself reconnects from: the current uid's entry in the
 * persisted connections map. Reading it gives the address synchronously, before
 * the wallet chunk loads, without importing wagmi.
 */
function readPersistedAddress(): WalletAddress | undefined {
  if (!hasWalletSession() || typeof window === "undefined") return undefined;
  try {
    const persisted: unknown = JSON.parse(window.localStorage.getItem("wagmi.store") ?? "null");
    if (!isWalletStore(persisted)) return undefined;
    const { current, connections } = persisted.state ?? {};
    const connection = connections?.value?.find(([uid]) => uid === current);
    const address = connection?.[1]?.accounts?.[0];
    return isWalletAddress(address) ? address : undefined;
  } catch {
    return undefined;
  }
}

let sessionAddress: WalletAddress | null = null;
let sessionAddressRead = false;
const sessionAddressListeners = new Set<() => void>();

function sessionAddressSnapshot(): WalletAddress | null {
  if (!sessionAddressRead) {
    sessionAddress = readPersistedAddress() ?? null;
    sessionAddressRead = true;
  }
  return sessionAddress;
}

function subscribeSessionAddress(listener: () => void): () => void {
  sessionAddressListeners.add(listener);
  return () => {
    sessionAddressListeners.delete(listener);
  };
}

/** The lazy bridge publishes here so an in-tab connect reaches every route. */
function setSessionAddress(address: WalletAddress | null): void {
  if (sessionAddressSnapshot() === address) return;
  sessionAddress = address;
  sessionAddressRead = true;
  for (const listener of sessionAddressListeners) listener();
}

/** The connected wallet, readable before the wallet chunk loads and outside it. */
export function useWalletAddress(): WalletAddress | undefined {
  return (
    useSyncExternalStore(subscribeSessionAddress, sessionAddressSnapshot, sessionAddressSnapshot) ??
    undefined
  );
}

interface WagmiRuntimeComponentProps {
  readonly children?: ReactNode;
  readonly hydrate?: boolean;
}

interface WagmiRuntime {
  readonly hydrate: ComponentType<WagmiRuntimeComponentProps>;
  readonly context: ComponentType<WagmiRuntimeComponentProps>;
}

let loadedWagmiRuntime: WagmiRuntime | null = null;
let wagmiRuntimePromise: Promise<WagmiRuntime> | null = null;
const loadedWagmiRuntimeListeners = new Set<() => void>();

function subscribeLoadedWagmiRuntime(listener: () => void): () => void {
  loadedWagmiRuntimeListeners.add(listener);
  return () => {
    loadedWagmiRuntimeListeners.delete(listener);
  };
}

function loadedWagmiRuntimeSnapshot(): WagmiRuntime | null {
  return loadedWagmiRuntime;
}

function loadWagmiRuntime(): Promise<WagmiRuntime> {
  wagmiRuntimePromise ??= Promise.all([
    import("wagmi"),
    import("@/config/web3-loader").then((module) => module.loadWeb3Config()),
  ]).then(
    ([
      { WagmiContext, WagmiProvider, useConnection, useDisconnect, useConnect, useSignMessage },
      config,
    ]) => {
      function ConnectionBridge({ children }: { children?: ReactNode }) {
        const { address, chainId, isConnected, status } = useConnection();
        const { mutate: disconnect } = useDisconnect();
        const wasConnected = useRef(false);

        useEffect(() => {
          // Until reconnection settles the store still holds the last session, so
          // only a real connected -> disconnected transition may clear the address.
          if (status === "connected") {
            wasConnected.current = true;
            if (address === undefined) return;
            setSessionAddress(address);
          } else if (status === "disconnected" && wasConnected.current) {
            setSessionAddress(null);
          }
        }, [address, status]);

        const value = useMemo<WalletConnection>(
          () => ({
            address,
            chainId,
            isConnected,
            disconnect: () => {
              disconnect();
              setSessionAddress(null);
            },
          }),
          [address, chainId, isConnected, disconnect],
        );
        return (
          <WalletConnectionContext.Provider value={value}>
            {children}
          </WalletConnectionContext.Provider>
        );
      }

      function WagmiWarmup() {
        useConnect();
        useSignMessage();
        return null;
      }

      function WalletRuntime({ children }: { children?: ReactNode }) {
        return (
          <WagmiProvider config={config}>
            <WagmiMountedContext.Provider value={true}>
              <ConnectionBridge>{children}</ConnectionBridge>
              <WagmiWarmup />
            </WagmiMountedContext.Provider>
          </WagmiProvider>
        );
      }

      function WalletContext({ children }: { children?: ReactNode }) {
        return (
          <WagmiContext.Provider value={config}>
            <WagmiMountedContext.Provider value={true}>
              <ConnectionBridge>{children}</ConnectionBridge>
            </WagmiMountedContext.Provider>
          </WagmiContext.Provider>
        );
      }

      const runtime: WagmiRuntime = { hydrate: WalletRuntime, context: WalletContext };
      loadedWagmiRuntime = runtime;
      for (const listener of loadedWagmiRuntimeListeners) listener();
      return runtime;
    },
  );
  return wagmiRuntimePromise;
}

registerWalletRuntimePreloader(loadWagmiRuntime);

function useLoadedWagmiRuntime(): WagmiRuntime | null {
  return useSyncExternalStore(subscribeLoadedWagmiRuntime, loadedWagmiRuntimeSnapshot, () => null);
}

function isWagmiContextError(error: Error): boolean {
  return error.name === "WagmiProviderNotFoundError";
}

const STILL: CSSProperties = { animation: "none" };

function WalletContextFallback() {
  return (
    <output aria-busy="true" aria-live="polite" className="flex flex-col gap-2 p-panel">
      <span className="sr-only">Loading wallet</span>
      <Skeleton aria-hidden="true" style={STILL} className="h-control w-32 rounded-control" />
      <SkeletonText aria-hidden="true" style={STILL} className="w-full type-body" />
      <SkeletonText aria-hidden="true" style={STILL} className="w-4/5 type-body" />
    </output>
  );
}

interface WalletHookBoundaryProps {
  readonly children: ReactNode;
  readonly fallback: ReactNode;
}

interface WalletHookBoundaryState {
  readonly error: Error | null;
}

class WalletHookBoundary extends Component<WalletHookBoundaryProps, WalletHookBoundaryState> {
  override state: WalletHookBoundaryState = { error: null };

  static getDerivedStateFromError(error: unknown): WalletHookBoundaryState {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  override render(): ReactNode {
    if (this.state.error !== null) {
      if (!isWagmiContextError(this.state.error)) throw this.state.error;
      return this.props.fallback;
    }
    return this.props.children;
  }
}

/** Outside a provider the wagmi core is only reachable on demand. */
async function disconnectWalletSession(): Promise<void> {
  setSessionAddress(null);
  try {
    const [{ disconnect }, config] = await Promise.all([
      import("wagmi/actions"),
      import("@/config/web3-loader").then((module) => module.loadWeb3Config()),
    ]);
    await Promise.all(
      [...config.state.connections.values()].map((connection) =>
        disconnect(config, { connector: connection.connector }),
      ),
    );
  } catch {
    // The session store is already cleared; the next mount starts disconnected.
  }
}

/**
 * The provider's live context inside the lazy boundary, the persisted session
 * outside it: the nav renders above every subtree that mounts a provider.
 */
export function useWalletConnection(): WalletConnection {
  const connection = useContext(WalletConnectionContext);
  const address = useWalletAddress();
  return useMemo<WalletConnection>(() => {
    if (connection !== NO_CONNECTION) return connection;
    return {
      address,
      chainId: undefined,
      isConnected: address !== undefined,
      disconnect: () => {
        if (address === undefined) return;
        void disconnectWalletSession();
      },
    };
  }, [connection, address]);
}

export function useWalletAvailable(): boolean {
  return useContext(WalletRuntimeScope);
}

export function WalletRoot({ children }: { children?: ReactNode }) {
  const requested = useSyncExternalStore(
    subscribeWalletRuntime,
    walletRuntimeSnapshot,
    () => false,
  );
  const runtime = useLoadedWagmiRuntime();

  useEffect(() => {
    if (requested) return () => {};
    return scheduleIdlePrewarm(requestWalletRuntime);
  }, [requested]);

  useEffect(() => {
    if (!requested || runtime !== null) return;
    void loadWagmiRuntime().catch(() => null);
  }, [requested, runtime]);

  const Hydrate = runtime?.hydrate ?? null;

  return (
    <WalletRuntimeScope.Provider value={true}>
      {children}
      {requested && Hydrate !== null ? <Hydrate hydrate /> : null}
    </WalletRuntimeScope.Provider>
  );
}

export function WalletProvider({
  children,
  fallback,
}: {
  children: ReactNode;
  fallback?: ReactNode;
}) {
  const mounted = useContext(WagmiMountedContext);
  const scoped = useContext(WalletRuntimeScope);
  const runtime = useLoadedWagmiRuntime();

  useEffect(() => {
    if (mounted || !scoped || runtime !== null || fallback === undefined) return;
    requestWalletRuntime();
    void loadWagmiRuntime().catch(() => null);
  }, [fallback, mounted, runtime, scoped]);

  if (mounted || !scoped) return children;
  if (runtime === null) {
    if (fallback !== undefined) return fallback;
    return <WalletHookBoundary fallback={<WalletContextFallback />}>{children}</WalletHookBoundary>;
  }
  const ContextProvider = runtime.context;
  return <ContextProvider>{children}</ContextProvider>;
}
