/// <reference types="bun-types" />
import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";

import "../../../test/setup";
import { registerLight, resetLightRegistry, setOverlayOpen } from "./registry";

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

function stubPositiveRects(): void {
  for (const node of mounted) {
    node.getBoundingClientRect = (): DOMRect => new DOMRect(10, 20, 100, 40);
  }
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

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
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

  test("mounting many surfaces defers style and geometry reads to a frame", async () => {
    batch += 1;
    mount(SURFACE_COUNT);
    stubPositiveRects();
    const rects = trackRects();
    const reads = trackStyle();

    for (const node of mounted) stops.push(registerLight(node));

    expect(reads()).toBe(0);
    expect(rects.reads()).toBe(0);
    expect(mounted[0]?.style.getPropertyValue("--l-x")).toBe("");

    await flushFrames();

    expect(reads()).toBe(ROLES.length);
    expect(rects.reads()).toBe(SURFACE_COUNT);
    expect(mounted[0]?.style.getPropertyValue("--l-x")).not.toBe("");
  });

  test("heights resolve once per signature, not once per surface", async () => {
    batch += 1;
    mount(SURFACE_COUNT);
    stubPositiveRects();
    const reads = trackStyle();

    for (const node of mounted) stops.push(registerLight(node));
    await flushFrames();

    expect(reads()).toBe(ROLES.length);
    expect(reads()).toBeLessThan(SURFACE_COUNT);
  });

  test("unrelated data attributes share a height entry and unregister releases it", async () => {
    const make = (id: string, role: string): HTMLElement => {
      const node = document.createElement("div");
      node.dataset.role = role;
      node.dataset.light = "true";
      node.dataset.id = id;
      node.style.setProperty("--surface-light", "panel");
      node.style.setProperty("--l-h0", "6px");
      node.getBoundingClientRect = (): DOMRect => new DOMRect(10, 20, 100, 40);
      document.body.append(node);
      mounted.push(node);
      return node;
    };
    const control = make("control-a", "control");
    const keeper = make("keeper", "well");
    const reads = trackStyle();

    const stopControl = registerLight(control);
    const stopKeeper = registerLight(keeper);
    await flushFrames();
    expect(reads()).toBe(2);

    stopControl();
    const controlAgain = make("control-b", "control");
    const stopAgain = registerLight(controlAgain);
    await flushFrames();
    expect(reads()).toBe(3);

    stopAgain();
    stopKeeper();
  });

  test("a theme change drops the cached heights", async () => {
    batch += 1;
    mount(SURFACE_COUNT);
    stubPositiveRects();
    const reads = trackStyle();

    for (const node of mounted) stops.push(registerLight(node));
    await flushFrames();
    expect(reads()).toBe(ROLES.length);

    document.documentElement.className = "dark";
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    });

    mount(SURFACE_COUNT);
    stubPositiveRects();
    for (const node of mounted.slice(SURFACE_COUNT)) {
      stops.push(registerLight(node));
    }
    await flushFrames();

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

    for (const node of mounted) {
      stops.push(registerLight(node));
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

  test("mounting and unmounting keeps global listeners and observers alive", () => {
    const Fake = installIntersection();
    const add = spyOn(window, "addEventListener");
    const remove = spyOn(window, "removeEventListener");
    restores.push(
      () => add.mockRestore(),
      () => remove.mockRestore(),
    );
    batch += 1;
    mount(1, ["control"]);
    const first = mounted[0];
    if (first === undefined) throw new Error("missing mounted surface");

    const stopFirst = registerLight(first);
    const adds = add.mock.calls.length;
    const observer = Fake.instances[0];
    stopFirst();

    batch += 1;
    mount(1, ["control"]);
    const second = mounted[1];
    if (second === undefined) throw new Error("missing mounted surface");
    const stopSecond = registerLight(second);
    stops.push(stopSecond);

    expect(remove).not.toHaveBeenCalled();
    expect(add).toHaveBeenCalledTimes(adds);
    expect(Fake.instances).toHaveLength(1);
    expect(Fake.instances[0]).toBe(observer);
    expect(observer?.targets.has(second)).toBe(true);
  });

  test("pointer sun writes pause while an overlay is open", async () => {
    const media = Object.getOwnPropertyDescriptor(window, "matchMedia");
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }),
    });
    restores.push(() => {
      if (media === undefined) Reflect.deleteProperty(window, "matchMedia");
      else Object.defineProperty(window, "matchMedia", media);
    });
    batch += 1;
    mount(1, ["control"]);
    stubPositiveRects();
    const node = mounted[0];
    if (node === undefined) throw new Error("missing mounted surface");
    stops.push(registerLight(node));
    await flushFrames(4);

    window.dispatchEvent(new MouseEvent("pointermove", { clientX: 900, clientY: 700 }));
    await wait(40);
    await flushFrames(4);
    const moved = node.style.getPropertyValue("--l-x");
    expect(moved).not.toBe("");

    setOverlayOpen(true);
    window.dispatchEvent(new MouseEvent("pointermove", { clientX: 100, clientY: 100 }));
    await wait(40);
    await flushFrames(4);
    expect(node.style.getPropertyValue("--l-x")).toBe(moved);

    setOverlayOpen(false);
    await wait(40);
    await flushFrames(4);
    expect(node.style.getPropertyValue("--l-x")).not.toBe(moved);
  });
});
