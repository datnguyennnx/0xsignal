/// <reference types="bun-types" />
import { afterAll, afterEach, beforeEach, describe, expect, mock, spyOn, test } from "bun:test";

import { stubModule } from "../../test/isolate";
import { queryClient } from "./query-client";
import { restoreDomGlobals } from "../../test/setup";
import { queryNamespacePolicy, resyncQueryRoots } from "./query-keys";

type PageListener = () => void;

interface PageEventTarget {
  addEventListener: (type: string, listener: PageListener) => void;
  removeEventListener: (type: string, listener: PageListener) => void;
}

interface PageEventBinding {
  readonly resolve: () => unknown;
  readonly type: string;
  readonly fires: () => boolean;
}

const asTarget = (value: unknown): PageEventTarget | null => {
  if (typeof value !== "object" || value === null) return null;
  const add = Reflect.get(value, "addEventListener");
  const remove = Reflect.get(value, "removeEventListener");
  if (typeof add !== "function" || typeof remove !== "function") return null;
  return value as PageEventTarget;
};

const isHidden = (): boolean =>
  (globalThis.document as { visibilityState?: string } | undefined)?.visibilityState === "hidden";

/** Rebind page-lifecycle subscriptions to the document/window installed by the current test. */
const watch = (listener: PageListener, bindings: readonly PageEventBinding[]): (() => void) => {
  const attached: { target: PageEventTarget; type: string; handler: PageListener }[] = [];
  for (const binding of bindings) {
    const target = asTarget(binding.resolve());
    if (target === null) continue;
    const handler = (): void => {
      if (binding.fires()) listener();
    };
    target.addEventListener(binding.type, handler);
    attached.push({ target, type: binding.type, handler });
  }
  return () => {
    for (const { target, type, handler } of attached) target.removeEventListener(type, handler);
  };
};

const documentTarget = (): unknown => globalThis.document;
const windowTarget = (): unknown => globalThis.window;

// The shared page-visibility module keeps one native binding per event type for the whole
// process; another file's fake document can pin it. Bind this file's fakes locally instead.
const pageVisibility = stubModule(await import("@/lib/page-visibility"), () => ({
  onPageResume: (listener: PageListener) =>
    watch(listener, [
      { resolve: documentTarget, type: "visibilitychange", fires: () => !isHidden() },
      { resolve: windowTarget, type: "pageshow", fires: () => true },
      { resolve: documentTarget, type: "resume", fires: () => true },
    ]),
  onPageSuspend: (listener: PageListener) =>
    watch(listener, [
      { resolve: documentTarget, type: "visibilitychange", fires: isHidden },
      { resolve: windowTarget, type: "pagehide", fires: () => true },
      { resolve: documentTarget, type: "freeze", fires: () => true },
    ]),
  wasPageDiscarded: () =>
    (globalThis.document as { wasDiscarded?: boolean } | undefined)?.wasDiscarded === true,
}));

const resumeSpecifier = "./resume-resync?isolated";
const { installResumeResync, shouldResync } = (await import(
  resumeSpecifier
)) as typeof import("./resume-resync");

const RESUME_RESYNC_AFTER_MS = 5 * 60_000;

type Listener = () => void;

interface FakeTarget {
  readonly listeners: Map<string, Set<Listener>>;
  readonly addEventListener: (type: string, listener: Listener) => void;
  readonly removeEventListener: (type: string, listener: Listener) => void;
}

interface FakeDocument extends FakeTarget {
  visibilityState: DocumentVisibilityState;
  wasDiscarded: boolean;
}

const createTarget = (): FakeTarget => {
  const listeners = new Map<string, Set<Listener>>();
  return {
    listeners,
    addEventListener: (type, listener) => {
      const bucket = listeners.get(type) ?? new Set<Listener>();
      bucket.add(listener);
      listeners.set(type, bucket);
    },
    removeEventListener: (type, listener) => {
      listeners.get(type)?.delete(listener);
    },
  };
};

let currentDocument: FakeDocument | null = null;
const cleanups: Array<() => void> = [];
const realDateNow = Date.now;
let nowMs = 0;

const installDocument = (
  visibilityState: DocumentVisibilityState,
  wasDiscarded = false,
): FakeDocument => {
  const fake: FakeDocument = { ...createTarget(), visibilityState, wasDiscarded };
  Object.defineProperty(globalThis, "document", { configurable: true, value: fake });
  currentDocument = fake;
  return fake;
};

const installWindow = (): FakeTarget => {
  const fake = createTarget();
  Object.defineProperty(globalThis, "window", { configurable: true, value: fake });
  return fake;
};

const dispatch = (target: FakeTarget | null, type: string): void => {
  const bucket = target?.listeners.get(type);
  if (!bucket) return;
  for (const listener of Array.from(bucket)) listener();
};

const dispatchVisibility = (visibilityState: DocumentVisibilityState): void => {
  if (!currentDocument) throw new Error("document is not installed");
  currentDocument.visibilityState = visibilityState;
  dispatch(currentDocument, "visibilitychange");
};

const track = (cleanup: () => void): (() => void) => {
  cleanups.push(cleanup);
  return cleanup;
};

const createInvalidateSpy = () => mock((_queryKey: readonly string[]): void => {});

const invalidatedRoots = (spy: ReturnType<typeof createInvalidateSpy>): string[] =>
  spy.mock.calls.map((call: unknown[]) => String((call[0] as readonly string[])[0]));

beforeEach(() => {
  cleanups.length = 0;
  currentDocument = null;
  nowMs = 1_000_000;
  Date.now = () => nowMs;
});

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  Date.now = realDateNow;
  restoreDomGlobals();
  currentDocument = null;
});

afterAll(() => {
  pageVisibility.restore();
});

describe("shouldResync", () => {
  test("is false without a hidden timestamp", () => {
    expect(shouldResync(null, 1_000_000, false)).toBe(false);
  });

  test("respects the threshold boundary", () => {
    const hiddenAt = 1_000_000;

    expect(shouldResync(hiddenAt, hiddenAt + RESUME_RESYNC_AFTER_MS - 1, false)).toBe(false);
    expect(shouldResync(hiddenAt, hiddenAt + RESUME_RESYNC_AFTER_MS, false)).toBe(true);
    expect(shouldResync(hiddenAt, hiddenAt + RESUME_RESYNC_AFTER_MS + 1, false)).toBe(true);
  });

  test("resyncs a discarded page even without a hidden timestamp", () => {
    expect(shouldResync(null, 1_000_000, true)).toBe(true);
    expect(shouldResync(1_000_000, 1_000_001, true)).toBe(true);
  });
});

describe("resync root policy", () => {
  test("resyncs exactly the namespaces flagged for wake resync", () => {
    const flagged = Object.entries(queryNamespacePolicy)
      .filter(([, policy]) => policy.resyncOnWake)
      .map(([name]) => name);

    expect(resyncQueryRoots.map((root) => root[0])).toEqual(flagged);
  });
});

describe("installResumeResync", () => {
  test("does not invalidate on a short hide and show", () => {
    installDocument("visible");
    installWindow();
    const invalidate = createInvalidateSpy();
    track(installResumeResync(invalidate));

    dispatchVisibility("hidden");
    nowMs += 1_000;
    dispatchVisibility("visible");

    expect(invalidate).not.toHaveBeenCalled();
  });

  test("invalidates user, whales, and market once after a long hide", () => {
    installDocument("visible");
    installWindow();
    const invalidate = createInvalidateSpy();
    track(installResumeResync(invalidate));

    dispatchVisibility("hidden");
    nowMs += RESUME_RESYNC_AFTER_MS;
    dispatchVisibility("visible");

    expect(invalidatedRoots(invalidate)).toEqual(["user", "whales", "market"]);
  });

  test("resyncs a discarded page even for a short gap", () => {
    const doc = installDocument("visible");
    installWindow();
    const invalidate = createInvalidateSpy();
    track(installResumeResync(invalidate));

    dispatchVisibility("hidden");
    nowMs += 1_000;
    doc.wasDiscarded = true;
    dispatchVisibility("visible");

    expect(invalidatedRoots(invalidate)).toEqual(["user", "whales", "market"]);
  });

  test("consumes the discard signal only once (short gaps after the restore stay cached)", () => {
    const doc = installDocument("visible");
    installWindow();
    const invalidate = createInvalidateSpy();
    track(installResumeResync(invalidate));

    // First resume: discarded page, short gap -> resync.
    dispatchVisibility("hidden");
    nowMs += 1_000;
    doc.wasDiscarded = true;
    dispatchVisibility("visible");

    expect(invalidatedRoots(invalidate)).toEqual(["user", "whales", "market"]);

    invalidate.mockClear();

    // Second resume: the sticky flag is still true, but the signal is spent.
    dispatchVisibility("hidden");
    nowMs += 1_000;
    dispatchVisibility("visible");

    expect(invalidate).not.toHaveBeenCalled();
  });

  test("still resyncs after a long gap once the discard signal was consumed", () => {
    const doc = installDocument("visible");
    installWindow();
    const invalidate = createInvalidateSpy();
    track(installResumeResync(invalidate));

    dispatchVisibility("hidden");
    nowMs += 1_000;
    doc.wasDiscarded = true;
    dispatchVisibility("visible");

    expect(invalidatedRoots(invalidate)).toEqual(["user", "whales", "market"]);

    invalidate.mockClear();

    dispatchVisibility("hidden");
    nowMs += RESUME_RESYNC_AFTER_MS;
    dispatchVisibility("visible");

    expect(invalidatedRoots(invalidate)).toEqual(["user", "whales", "market"]);
  });

  test("a reinstall after uninstall handles the discard signal again", () => {
    const doc = installDocument("visible");
    installWindow();
    const invalidate = createInvalidateSpy();
    const firstUninstall = track(installResumeResync(invalidate));

    dispatchVisibility("hidden");
    nowMs += 1_000;
    doc.wasDiscarded = true;
    dispatchVisibility("visible");

    expect(invalidatedRoots(invalidate)).toEqual(["user", "whales", "market"]);

    firstUninstall();
    invalidate.mockClear();

    track(installResumeResync(invalidate));

    dispatchVisibility("hidden");
    nowMs += 1_000;
    dispatchVisibility("visible");

    expect(invalidatedRoots(invalidate)).toEqual(["user", "whales", "market"]);
  });

  test("default invalidation only refetches observed (active) keys", () => {
    installDocument("visible");
    installWindow();
    const invalidateQueries = spyOn(queryClient, "invalidateQueries").mockResolvedValue(undefined);
    const uninstall = track(installResumeResync());

    try {
      dispatchVisibility("hidden");
      nowMs += RESUME_RESYNC_AFTER_MS;
      dispatchVisibility("visible");

      const filters = invalidateQueries.mock.calls.map(([value]) => value);
      expect(filters.map((value) => value?.queryKey)).toEqual([["user"], ["whales"], ["market"]]);
      expect(filters.every((value) => value?.refetchType === "active")).toBe(true);
    } finally {
      uninstall();
      invalidateQueries.mockRestore();
    }
  });

  test("uninstall stops further invalidations", () => {
    installDocument("visible");
    installWindow();
    const invalidate = createInvalidateSpy();
    const uninstall = track(installResumeResync(invalidate));

    uninstall();

    dispatchVisibility("hidden");
    nowMs += RESUME_RESYNC_AFTER_MS;
    dispatchVisibility("visible");

    expect(invalidate).not.toHaveBeenCalled();
  });

  test("a second install does not double-fire", () => {
    installDocument("visible");
    installWindow();
    const invalidate = createInvalidateSpy();
    const first = track(installResumeResync(invalidate));
    const second = track(installResumeResync(invalidate));

    expect(second).toBe(first);

    dispatchVisibility("hidden");
    nowMs += RESUME_RESYNC_AFTER_MS;
    dispatchVisibility("visible");

    expect(invalidatedRoots(invalidate)).toEqual(["user", "whales", "market"]);
  });

  test("uninstalling is idempotent", () => {
    installDocument("visible");
    const uninstall = track(installResumeResync(createInvalidateSpy()));

    uninstall();
    expect(() => uninstall()).not.toThrow();
  });

  test("is safe without a document (SSR)", () => {
    const invalidate = createInvalidateSpy();
    const uninstall = installResumeResync(invalidate);

    expect(typeof uninstall).toBe("function");
    expect(() => uninstall()).not.toThrow();
    expect(invalidate).not.toHaveBeenCalled();
  });
});
