/// <reference types="bun-types" />
import { afterEach, beforeEach, describe, expect, test } from "bun:test";

import "../../test/setup";

import {
  APPEARANCE_STORAGE_KEY,
  APPEARANCE_STORAGE_VERSION,
  DEFAULT_APPEARANCE,
} from "@/lib/appearance";
import { appearanceStorage, flushAppearanceStorage } from "@/lib/appearance-persist";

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

function writeOnce(): void {
  appearanceStorage.setItem(APPEARANCE_STORAGE_KEY, persisted);
  flushAppearanceStorage();
}

beforeEach(() => {
  installStorage(realStorage);
  writeOnce();
});

afterEach(() => {
  installStorage(realStorage);
  realStorage.removeItem(APPEARANCE_STORAGE_KEY);
});

describe("appearance storage failures", () => {
  test("a failed remove does not throw", () => {
    installStorage(failingStorage(new Error("SecurityError")));

    expect(() => appearanceStorage.removeItem(APPEARANCE_STORAGE_KEY)).not.toThrow();
  });

  test("a failed write stays silent", () => {
    installStorage(failingStorage(new Error("QuotaExceededError")));

    expect(() => writeOnce()).not.toThrow();
  });
});
