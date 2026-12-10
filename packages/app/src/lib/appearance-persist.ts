import type { PersistStorage } from "zustand/middleware";

import {
  APPEARANCE_STORAGE_KEY,
  APPEARANCE_STORAGE_VERSION,
  readStoredAppearance,
} from "@/lib/appearance";
import type { PersistedAppearance, ResolvedAppearance } from "@/lib/appearance-schema";

const APPEARANCE_WRITE_DELAY_MS = 150;

export type AppearancePersistOperation = "write" | "remove";

export type AppearancePersistFailureReporter = (
  operation: AppearancePersistOperation,
  error: unknown,
) => void;

let failureReporter: AppearancePersistFailureReporter | null = null;
let failureReported = false;

export function setAppearancePersistFailureReporter(
  reporter: AppearancePersistFailureReporter | null,
): void {
  failureReporter = reporter;
}

function attemptStorage(operation: AppearancePersistOperation, run: () => void): void {
  try {
    run();
  } catch (error) {
    if (!failureReported) {
      failureReported = true;
      failureReporter?.(operation, error);
    }
    return;
  }
  failureReported = false;
}

let pendingWrite: string | null = null;
let writeTimer: ReturnType<typeof setTimeout> | null = null;

export function flushAppearanceStorage(): void {
  if (writeTimer !== null) {
    clearTimeout(writeTimer);
    writeTimer = null;
  }
  const write = pendingWrite;
  pendingWrite = null;
  if (write === null) return;
  attemptStorage("write", () => {
    localStorage.setItem(APPEARANCE_STORAGE_KEY, write);
  });
}

function cancelAppearanceWrite(): void {
  if (writeTimer !== null) {
    clearTimeout(writeTimer);
    writeTimer = null;
  }
  pendingWrite = null;
}

function scheduleAppearanceWrite(value: unknown, delay: number = APPEARANCE_WRITE_DELAY_MS): void {
  pendingWrite = JSON.stringify(value);
  if (writeTimer !== null) return;
  writeTimer = setTimeout(flushAppearanceStorage, delay);
}

const readAppearanceSnapshot = (): {
  state: ResolvedAppearance;
  version: number;
} => ({ state: readStoredAppearance(), version: APPEARANCE_STORAGE_VERSION });

export const appearanceStorage: PersistStorage<PersistedAppearance> = {
  getItem: () => readAppearanceSnapshot(),
  setItem: (_name, value) => {
    scheduleAppearanceWrite(value);
  },
  removeItem: () => {
    cancelAppearanceWrite();
    attemptStorage("remove", () => {
      localStorage.removeItem(APPEARANCE_STORAGE_KEY);
    });
  },
};

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", flushAppearanceStorage);
  window.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushAppearanceStorage();
  });
}
