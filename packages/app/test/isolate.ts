// oxlint-disable typescript/no-unsafe-type-assertion, typescript/no-unnecessary-type-parameters
import { spyOn } from "bun:test";

type ModuleNamespace = Record<string, unknown>;

interface RestorableSpy {
  mockImplementation(fn: (...args: never[]) => unknown): void;
  mockReturnValue(value: unknown): void;
  mockRestore(): void;
}

export interface ModuleStubScope {
  restore(): void;
}

/** Order-safe module stubbing: Bun cannot un-register `mock.module`, but a namespace spy restores. */
export function stubModule<T extends object>(
  namespace: T,
  overrides: () => Record<string, unknown>,
): ModuleStubScope {
  const spies: RestorableSpy[] = [];
  for (const [name, value] of Object.entries(overrides())) {
    const target = namespace as ModuleNamespace;
    if (typeof Reflect.get(target, name) !== "function") {
      const descriptor = Object.getOwnPropertyDescriptor(target, name);
      Object.defineProperty(target, name, { configurable: true, enumerable: true, value });
      spies.push({
        mockImplementation: () => {},
        mockReturnValue: () => {},
        mockRestore: () => {
          if (descriptor === undefined) Reflect.deleteProperty(target, name);
          else Object.defineProperty(target, name, descriptor);
        },
      });
      continue;
    }
    const spy = spyOn(target, name) as unknown as RestorableSpy;
    if (typeof value === "function") {
      spy.mockImplementation(value as (...args: never[]) => unknown);
      Object.assign(spy, value);
    } else {
      spy.mockReturnValue(value);
    }
    spies.push(spy);
  }
  return {
    restore: (): void => {
      for (let index = spies.length - 1; index >= 0; index -= 1) spies[index]?.mockRestore();
    },
  };
}

/** Snapshot global constructors a DOM-installing helper may replace, so `afterAll` can restore the realm. */
export function captureGlobals(names: readonly string[]): () => void {
  const descriptors = new Map(
    names.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const),
  );
  return (): void => {
    for (const [name, descriptor] of descriptors) {
      if (descriptor === undefined) Reflect.deleteProperty(globalThis, name);
      else Object.defineProperty(globalThis, name, descriptor);
    }
  };
}
