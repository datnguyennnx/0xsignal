const NONCE_KEY_PREFIX = "0xsignal:hyperliquid:nonce:";
const TWO_DAYS_MS = 2 * 24 * 60 * 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export interface NonceStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export class StaleNonceError extends Error {
  constructor(nonce: number, now: number) {
    super(`Stored nonce ${nonce} is outside the accepted window around ${now}.`);
    this.name = "StaleNonceError";
  }
}

/** Hyperliquid rejects actions outside (now - 2 days, now + 1 day). */
export function assertNonceWithinWindow(nonce: number, now: number): void {
  if (!Number.isSafeInteger(nonce) || nonce < now - TWO_DAYS_MS || nonce > now + ONE_DAY_MS) {
    throw new StaleNonceError(nonce, now);
  }
}

type WithLock = <T>(address: string, run: () => Promise<T>) => Promise<T>;

export interface NonceIssuerOptions {
  readonly storage: NonceStorage;
  readonly now?: () => number;
  readonly withLock?: WithLock;
}

/**
 * One nonce per signer. Web Locks serialises signing across tabs; the document
 * queue serialises it within a tab, so signing calls never interleave. The
 * stored value is advanced even when a signature is later rejected.
 */
export function createNonceIssuer({
  storage,
  now = Date.now,
  withLock,
}: NonceIssuerOptions): (address: string) => Promise<number> {
  return (address) => {
    const key = `${NONCE_KEY_PREFIX}${address.toLowerCase()}`;
    const issue = (): Promise<number> => {
      const timestamp = now();
      const stored = Number(storage.getItem(key));
      const candidate = Number.isSafeInteger(stored) ? Math.max(timestamp, stored + 1) : timestamp;
      assertNonceWithinWindow(candidate, timestamp);
      storage.setItem(key, String(candidate));
      return Promise.resolve(candidate);
    };
    return withLock === undefined ? issue() : withLock(key, issue);
  };
}

interface LockManagerLike {
  request<T>(name: string, run: () => Promise<T>): Promise<T>;
}

const isLockManager = (value: unknown): value is LockManagerLike =>
  typeof value === "object" &&
  value !== null &&
  typeof Reflect.get(value, "request") === "function";

const getLockManager = (): LockManagerLike | null => {
  const navigatorValue: unknown = Reflect.get(globalThis, "navigator");
  if (typeof navigatorValue !== "object" || navigatorValue === null) return null;
  const locks: unknown = Reflect.get(navigatorValue, "locks");
  return isLockManager(locks) ? locks : null;
};

/** FIFO per key: a call starts only after every earlier call for that key settled. */
function createSerialQueue(): WithLock {
  const tails = new Map<string, Promise<unknown>>();
  return (key, run) => {
    const previous = tails.get(key) ?? Promise.resolve();
    const result = previous.then(run, run);
    const settled = result.then(
      () => null,
      () => null,
    );
    tails.set(key, settled);
    void settled.finally(() => {
      if (tails.get(key) === settled) tails.delete(key);
    });
    return result;
  };
}

const documentQueue = createSerialQueue();

export interface BrowserNonceIssuerOptions {
  readonly storage: NonceStorage;
  readonly locks: LockManagerLike | null;
  readonly now?: () => number;
}

/**
 * Web Locks gives cross-tab exclusion. Without it the document queue still
 * gives same-tab exclusion, so signing stays available instead of refusing.
 */
export function createLockedNonceIssuer({
  storage,
  locks,
  now,
}: BrowserNonceIssuerOptions): (address: string) => Promise<number> {
  const withLock: WithLock =
    locks === null
      ? documentQueue
      : <T>(name: string, run: () => Promise<T>) => locks.request(`0xsignal-nonce:${name}`, run);
  return createNonceIssuer({ storage, now: now ?? Date.now, withLock });
}

export function createBrowserNonceIssuer(): (address: string) => Promise<number> {
  return createLockedNonceIssuer({
    storage: window.localStorage,
    locks: getLockManager(),
  });
}
