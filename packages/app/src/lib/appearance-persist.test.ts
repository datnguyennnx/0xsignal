/// <reference types="bun-types" />
import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";

import "../../test/setup";

import {
  APPEARANCE_STORAGE_KEY,
  APPEARANCE_STORAGE_VERSION,
  DEFAULT_APPEARANCE,
} from "@/lib/appearance";
import {
  appearanceStorage,
  flushAppearanceStorage,
  setAppearancePersistFailureReporter,
} from "@/lib/appearance-persist";

const realStorage = globalThis.localStorage;

const persisted = { state: DEFAULT_APPEARANCE, version: APPEARANCE_STORAGE_VERSION };

function installStorage(storage: Storage): void {
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    writable: true,
    value: storage,
  });
}

function failingStorage(error: Error): Storage {
  const fail = (): never => {
    throw error;
  };
  return {
    length: 0,
    clear: fail,
    getItem: () => null,
    key: () => null,
    removeItem: fail,
    setItem: fail,
  };
}

const captureReporter = () => mock((_operation: unknown, _error: unknown) => {});

function writeOnce(): void {
  appearanceStorage.setItem(APPEARANCE_STORAGE_KEY, persisted);
  flushAppearanceStorage();
}

beforeEach(() => {
  installStorage(realStorage);
  writeOnce();
  setAppearancePersistFailureReporter(null);
});

afterEach(() => {
  setAppearancePersistFailureReporter(null);
  installStorage(realStorage);
  realStorage.removeItem(APPEARANCE_STORAGE_KEY);
});

describe("appearance storage failures", () => {
  test("a failed write reports once and keeps the app working", () => {
    const failure = new Error("QuotaExceededError");
    installStorage(failingStorage(failure));
    const reporter = captureReporter();
    setAppearancePersistFailureReporter(reporter);

    writeOnce();
    writeOnce();

    expect(reporter.mock.calls).toEqual([["write", failure]]);
  });

  test("a failed remove reports on the same channel", () => {
    const failure = new Error("SecurityError");
    installStorage(failingStorage(failure));
    const reporter = captureReporter();
    setAppearancePersistFailureReporter(reporter);

    expect(() => appearanceStorage.removeItem(APPEARANCE_STORAGE_KEY)).not.toThrow();

    expect(reporter.mock.calls).toEqual([["remove", failure]]);
  });

  test("reports again only after a successful write", () => {
    const reporter = captureReporter();
    setAppearancePersistFailureReporter(reporter);

    installStorage(failingStorage(new Error("full")));
    writeOnce();

    installStorage(realStorage);
    writeOnce();

    installStorage(failingStorage(new Error("full again")));
    writeOnce();

    expect(reporter).toHaveBeenCalledTimes(2);
  });

  test("a failure without a wired reporter stays silent", () => {
    installStorage(failingStorage(new Error("QuotaExceededError")));

    expect(() => writeOnce()).not.toThrow();
  });
});
