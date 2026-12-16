/// <reference types="bun-types" />
import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";

import "../../../test/setup";
import { registerLight, resetLightRegistry } from "./registry";

const ROLES = ["control", "well", "overlay"] as const;
const ZERO_GAIN_ROLES = ["pane", "card"] as const;
const SURFACE_COUNT = 30;

const restores: (() => void)[] = [];
const stops: (() => void)[] = [];
const mounted: HTMLElement[] = [];
let batch = 0;

const IO_DESCRIPTOR = Object.getOwnPropertyDescriptor(globalThis, "IntersectionObserver");

class FakeIntersectionObserver {
  static instances: FakeIntersectionObserver[] = [];
  readonly targets = new Set<Element>();
  private readonly callback: IntersectionObserverCallback;

  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback;
    FakeIntersectionObserver.instances.push(this);
  }

  observe(target: Element): void {
    this.targets.add(target);
  }

  unobserve(target: Element): void {
    this.targets.delete(target);
  }

  disconnect(): void {
    this.targets.clear();
  }

  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }

  emit(entries: { target: Element; isIntersecting: boolean; box: DOMRect }[]): void {
    this.callback(
      entries.map(({ target, isIntersecting, box }) => ({
        target,
        isIntersecting,
        boundingClientRect: box,
      })) as unknown as IntersectionObserverEntry[],
      this as unknown as IntersectionObserver,
    );
  }
}

function installIntersection(): typeof FakeIntersectionObserver {
  FakeIntersectionObserver.instances = [];
  class InstalledIntersectionObserver extends FakeIntersectionObserver {}
  Object.defineProperty(globalThis, "IntersectionObserver", {
    configurable: true,
    writable: true,
    value: InstalledIntersectionObserver,
  });
  return InstalledIntersectionObserver;
}

function mount(count: number, roles: readonly string[] = ROLES): void {
  for (let index = 0; index < count; index += 1) {
    const node = document.createElement("div");
    node.dataset.role = roles[index % roles.length] ?? "control";
    node.dataset.light = "true";
    node.dataset.batch = String(batch);
    node.style.setProperty("--surface-light", "panel");
    node.style.setProperty("--l-h0", "6px");
    document.body.append(node);
    mounted.push(node);
  }
}

function trackRects(): { reads: () => number; reset: () => void } {
  let reads = 0;
  for (const node of mounted) {
    const rect = node.getBoundingClientRect.bind(node);
    node.getBoundingClientRect = (): DOMRect => {
      reads += 1;
      return rect();
    };
  }
  return {
    reads: () => reads,
    reset: () => {
      reads = 0;
    },
  };
}

function trackStyle(): () => number {
  const style = spyOn(globalThis, "getComputedStyle");
  restores.push(() => style.mockRestore());
  return () =>
    style.mock.calls.filter(([target]) => mounted.includes(target as HTMLElement)).length;
}

async function flushFrames(count = 2): Promise<void> {
  for (let index = 0; index < count; index += 1) {
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve());
    });
  }
}

describe("light registry reads", () => {
  beforeEach(() => {
    resetLightRegistry();
    Reflect.deleteProperty(globalThis, "IntersectionObserver");
  });

  afterEach(() => {
    for (const stop of stops.splice(0)) stop();
    resetLightRegistry();
    for (const restore of restores.splice(0)) restore();
    document.body.innerHTML = "";
    document.documentElement.className = "";
    document.documentElement.removeAttribute("style");
    mounted.length = 0;
    FakeIntersectionObserver.instances = [];
    if (IO_DESCRIPTOR === undefined) Reflect.deleteProperty(globalThis, "IntersectionObserver");
    else Object.defineProperty(globalThis, "IntersectionObserver", IO_DESCRIPTOR);
  });

  test("mounting many surfaces reads no style and no geometry", () => {
    batch += 1;
    mount(SURFACE_COUNT);
    const rects = trackRects();
    const reads = trackStyle();

    for (const node of mounted) stops.push(registerLight(node));

    expect(reads()).toBe(0);
    expect(rects.reads()).toBe(0);
  });

  test("heights resolve once per signature, not once per surface", () => {
    batch += 1;
    mount(SURFACE_COUNT);
    const reads = trackStyle();

    for (const node of mounted) stops.push(registerLight(node, { prime: true }));

    expect(reads()).toBe(ROLES.length);
    expect(reads()).toBeLessThan(SURFACE_COUNT);
  });

  test("a theme change drops the cached heights", async () => {
    batch += 1;
    mount(SURFACE_COUNT);
    const reads = trackStyle();

    for (const node of mounted) stops.push(registerLight(node, { prime: true }));
    expect(reads()).toBe(ROLES.length);

    document.documentElement.className = "dark";
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    });

    mount(SURFACE_COUNT);
    for (const node of mounted.slice(SURFACE_COUNT)) {
      stops.push(registerLight(node, { prime: true }));
    }

    expect(reads()).toBe(ROLES.length * 2);
  });

  test("starts hidden and measures nothing until IntersectionObserver reveals", async () => {
    const Fake = installIntersection();
    batch += 1;
    mount(2, ["control"]);
    const rects = trackRects();
    const reads = trackStyle();

    for (const node of mounted) stops.push(registerLight(node));
    await flushFrames();

    expect(reads()).toBe(0);
    expect(rects.reads()).toBe(0);

    const observer = Fake.instances[0];
    expect(observer?.targets.size).toBe(2);

    const first = mounted[0];
    if (first === undefined) throw new Error("missing mounted surface");
    observer?.emit([{ target: first, isIntersecting: true, box: new DOMRect(10, 20, 100, 40) }]);

    expect(reads()).toBe(1);
    expect(rects.reads()).toBe(0);
    expect(first.style.getPropertyValue("--l-x")).not.toBe("");
    expect(mounted[1]?.style.getPropertyValue("--l-x")).toBe("");
  });

  test("scroll frames defer layout until the scroll settles", async () => {
    const Fake = installIntersection();
    batch += 1;
    mount(3, ["control"]);
    const reads = trackStyle();
    let rectReads = 0;
    for (const node of mounted) {
      node.getBoundingClientRect = (): DOMRect => {
        rectReads += 1;
        return new DOMRect(500, 380, 100, 40);
      };
    }

    for (const node of mounted) stops.push(registerLight(node));
    const observer = Fake.instances[0];
    observer?.emit(
      mounted.map((node) => ({
        target: node,
        isIntersecting: true,
        box: new DOMRect(10, 20, 100, 40),
      })),
    );

    expect(rectReads).toBe(0);
    expect(reads()).toBe(1);
    const first = mounted[0];
    if (first === undefined) throw new Error("missing mounted surface");
    const revealed = first.style.getPropertyValue("--l-x");

    for (let index = 0; index < 5; index += 1) {
      window.dispatchEvent(new Event("scroll"));
      await flushFrames(1);
    }
    expect(rectReads).toBe(0);

    await new Promise<void>((resolve) => {
      setTimeout(resolve, 150);
    });
    await flushFrames();

    expect(rectReads).toBe(3);
    expect(reads()).toBe(1);
    expect(first.style.getPropertyValue("--l-x")).not.toBe(revealed);
  });

  test("replaces the observer when the global IntersectionObserver changes", () => {
    const First = installIntersection();
    batch += 1;
    mount(1, ["control"]);
    const first = mounted[0];
    if (first === undefined) throw new Error("missing mounted surface");
    stops.push(registerLight(first));
    expect(First.instances[0]).toBeDefined();

    const Second = installIntersection();
    batch += 1;
    mount(2, ["control"]);
    for (const node of mounted.slice(1)) stops.push(registerLight(node));

    expect(Second.instances).toHaveLength(1);
    expect(Second.instances[0]?.targets.size).toBe(3);
  });

  test("reset clears entries and observers left by another suite", () => {
    const Fake = installIntersection();
    batch += 1;
    mount(1, ["control"]);
    const node = mounted[0];
    if (node === undefined) throw new Error("missing mounted surface");
    registerLight(node);
    expect(Fake.instances[0]).toBeDefined();

    resetLightRegistry();
    const Next = installIntersection();
    batch += 1;
    mount(2, ["control"]);
    for (const fresh of mounted.slice(1)) stops.push(registerLight(fresh));

    expect(Next.instances).toHaveLength(1);
    expect(Next.instances[0]?.targets.size).toBe(2);
  });

  test("zero-gain roles are never measured or written", async () => {
    const Fake = installIntersection();
    batch += 1;
    mount(2, ZERO_GAIN_ROLES);
    const rects = trackRects();
    const reads = trackStyle();

    for (const [index, node] of mounted.entries()) {
      stops.push(registerLight(node, { prime: index === 0 }));
    }
    Fake.instances[0]?.emit(
      mounted.map((node) => ({
        target: node,
        isIntersecting: true,
        box: new DOMRect(10, 20, 100, 40),
      })),
    );
    await flushFrames();

    expect(reads()).toBe(0);
    expect(rects.reads()).toBe(0);
    for (const node of mounted) expect(node.style.getPropertyValue("--l-x")).toBe("");
  });
});
