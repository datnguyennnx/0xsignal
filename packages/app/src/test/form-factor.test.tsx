/// <reference types="bun-types" />
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { act, type RenderResult } from "@testing-library/react";

import { FormFactorBoundary, formFactorForWidth, useFormFactor } from "@/lib/form-factor";
import type { FormFactor } from "@/lib/form-factor";

import { cleanup, renderDom } from "../../test/render";

const ROOT_FONT_SIZE_PX = 16;

const BREAKPOINT_CASES: readonly { readonly widthRem: number; readonly factor: FormFactor }[] = [
  { widthRem: 30, factor: "compact" },
  { widthRem: 47.99, factor: "compact" },
  { widthRem: 48, factor: "medium" },
  { widthRem: 63.99, factor: "medium" },
  { widthRem: 64, factor: "expanded" },
  { widthRem: 120, factor: "expanded" },
];

const CONTRACT_FACTORS = ["compact", "medium", "expanded"] as const satisfies readonly FormFactor[];

const MOBILE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148";
const DESKTOP_UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36";

type ChangeListener = (event: { readonly matches: boolean; readonly media: string }) => void;

const mediaLengthPx = (raw: string): number => {
  const amount = Number(raw.replace(/(?:rem|px)$/, ""));
  return raw.endsWith("rem") ? amount * ROOT_FONT_SIZE_PX : amount;
};

type WidthCheck = readonly [RegExp, (widthPx: number, boundPx: number) => boolean];

const WIDTH_CHECKS: readonly WidthCheck[] = [
  [/min-width:\s*([\d.]+(?:rem|px))/, (widthPx, boundPx) => widthPx >= boundPx],
  [/max-width:\s*([\d.]+(?:rem|px))/, (widthPx, boundPx) => widthPx <= boundPx],
  [/(?<!-)width\s*>=\s*([\d.]+(?:rem|px))/, (widthPx, boundPx) => widthPx >= boundPx],
  [/(?<!-)width\s*>\s*([\d.]+(?:rem|px))/, (widthPx, boundPx) => widthPx > boundPx],
  [/(?<!-)width\s*<=\s*([\d.]+(?:rem|px))/, (widthPx, boundPx) => widthPx <= boundPx],
  [/(?<!-)width\s*<\s*([\d.]+(?:rem|px))/, (widthPx, boundPx) => widthPx < boundPx],
  [/(?<!-)width\s*:\s*([\d.]+(?:rem|px))/, (widthPx, boundPx) => widthPx === boundPx],
  [/([\d.]+(?:rem|px))\s*<=\s*width/, (widthPx, boundPx) => widthPx >= boundPx],
  [/([\d.]+(?:rem|px))\s*<\s*width/, (widthPx, boundPx) => widthPx > boundPx],
  [/([\d.]+(?:rem|px))\s*>=\s*width/, (widthPx, boundPx) => widthPx <= boundPx],
  [/([\d.]+(?:rem|px))\s*>\s*width/, (widthPx, boundPx) => widthPx < boundPx],
];

function matchesMediaQuery(media: string, widthPx: number): boolean {
  if (!media.includes("width")) return false;
  return WIDTH_CHECKS.every(([pattern, holds]) => {
    const match = pattern.exec(media);
    return match === null || match[1] === undefined || holds(widthPx, mediaLengthPx(match[1]));
  });
}

const mediaQueryLists: ControllableMediaQueryList[] = [];

class ControllableMediaQueryList {
  onchange: ChangeListener | null = null;

  readonly media: string;

  private readonly listeners = new Set<ChangeListener>();

  constructor(media: string) {
    this.media = media;
    mediaQueryLists.push(this);
  }

  get matches(): boolean {
    return matchesMediaQuery(this.media, window.innerWidth);
  }

  get subscriptionCount(): number {
    return this.listeners.size + (this.onchange === null ? 0 : 1);
  }

  addEventListener(type: string, listener: ChangeListener): void {
    if (type === "change") this.listeners.add(listener);
  }

  removeEventListener(type: string, listener: ChangeListener): void {
    if (type === "change") this.listeners.delete(listener);
  }

  addListener(listener: ChangeListener): void {
    this.listeners.add(listener);
  }

  removeListener(listener: ChangeListener): void {
    this.listeners.delete(listener);
  }

  dispatchEvent(): boolean {
    return false;
  }

  emit(): void {
    const event = { matches: this.matches, media: this.media };
    for (const listener of this.listeners) listener(event);
    this.onchange?.(event);
  }
}

interface ViewportListenerTracker {
  active(): number;
  restore(): void;
}

function trackViewportListeners(): ViewportListenerTracker {
  const active = new Set<EventListenerOrEventListenerObject>();
  const addDescriptor = Object.getOwnPropertyDescriptor(window, "addEventListener");
  const removeDescriptor = Object.getOwnPropertyDescriptor(window, "removeEventListener");
  const add = window.addEventListener.bind(window);
  const remove = window.removeEventListener.bind(window);
  const isViewportEvent = (type: string): boolean =>
    type === "resize" || type === "orientationchange";

  Object.defineProperty(window, "addEventListener", {
    configurable: true,
    writable: true,
    value: (
      type: string,
      listener: EventListenerOrEventListenerObject,
      options?: boolean | AddEventListenerOptions,
    ): void => {
      if (isViewportEvent(type)) active.add(listener);
      add(type, listener, options);
    },
  });

  Object.defineProperty(window, "removeEventListener", {
    configurable: true,
    writable: true,
    value: (
      type: string,
      listener: EventListenerOrEventListenerObject,
      options?: boolean | EventListenerOptions,
    ): void => {
      if (isViewportEvent(type)) active.delete(listener);
      remove(type, listener, options);
    },
  });

  return {
    active: () => active.size,
    restore: () => {
      if (addDescriptor === undefined) Reflect.deleteProperty(window, "addEventListener");
      else Object.defineProperty(window, "addEventListener", addDescriptor);
      if (removeDescriptor === undefined) Reflect.deleteProperty(window, "removeEventListener");
      else Object.defineProperty(window, "removeEventListener", removeDescriptor);
    },
  };
}

let trackedViewportListeners: ViewportListenerTracker | null = null;
let restoreWindowProperties: () => void = () => {};

function setViewportWidth(widthRem: number): void {
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    writable: true,
    value: widthRem * ROOT_FONT_SIZE_PX,
  });
}

function notifyViewportChange(): void {
  window.dispatchEvent(new window.Event("resize"));
  for (const list of mediaQueryLists) list.emit();
}

function changeViewport(widthRem: number): void {
  act(() => {
    setViewportWidth(widthRem);
    notifyViewportChange();
  });
}

function viewportSubscriptions(): number {
  const windowListeners = trackedViewportListeners?.active() ?? 0;
  const mediaListeners = mediaQueryLists.reduce((total, list) => total + list.subscriptionCount, 0);
  return windowListeners + mediaListeners;
}

function withUserAgent(userAgent: string, run: () => void): void {
  const shadow = Object.create(navigator) as Navigator;
  Object.defineProperty(shadow, "userAgent", { configurable: true, value: userAgent });
  const globalDescriptor = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const windowDescriptor = Object.getOwnPropertyDescriptor(window, "navigator");

  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    writable: true,
    value: shadow,
  });
  Object.defineProperty(window, "navigator", {
    configurable: true,
    writable: true,
    value: shadow,
  });

  try {
    run();
  } finally {
    if (globalDescriptor === undefined) Reflect.deleteProperty(globalThis, "navigator");
    else Object.defineProperty(globalThis, "navigator", globalDescriptor);
    if (windowDescriptor === undefined) Reflect.deleteProperty(window, "navigator");
    else Object.defineProperty(window, "navigator", windowDescriptor);
  }
}

const FormFactorProbe = () => {
  const factor = useFormFactor();
  return <output data-testid="form-factor">{factor}</output>;
};

const MobileNode = <span data-testid="boundary-mobile">mobile</span>;
const TabletNode = <span data-testid="boundary-tablet">tablet</span>;
const DesktopNode = <span data-testid="boundary-desktop">desktop</span>;

function renderBoundary(): RenderResult {
  return renderDom(
    <FormFactorBoundary mobile={MobileNode} tablet={TabletNode} desktop={DesktopNode} />,
  );
}

function renderBoundaryWithoutTablet(): RenderResult {
  return renderDom(<FormFactorBoundary mobile={MobileNode} desktop={DesktopNode} />);
}

function readFactor(view: RenderResult): FormFactor {
  const text = view.getByTestId("form-factor").textContent;
  if (text === "compact" || text === "medium" || text === "expanded") return text;
  throw new Error(`unexpected form factor: ${String(text)}`);
}

beforeEach(() => {
  const innerWidthDescriptor = Object.getOwnPropertyDescriptor(window, "innerWidth");
  const matchMediaDescriptor = Object.getOwnPropertyDescriptor(window, "matchMedia");

  restoreWindowProperties = (): void => {
    if (innerWidthDescriptor === undefined) Reflect.deleteProperty(window, "innerWidth");
    else Object.defineProperty(window, "innerWidth", innerWidthDescriptor);
    if (matchMediaDescriptor === undefined) Reflect.deleteProperty(window, "matchMedia");
    else Object.defineProperty(window, "matchMedia", matchMediaDescriptor);
  };

  mediaQueryLists.length = 0;
  trackedViewportListeners = trackViewportListeners();
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string): MediaQueryList =>
      new ControllableMediaQueryList(query) as unknown as MediaQueryList,
  });
  setViewportWidth(120);
});

afterEach(() => {
  cleanup();
  trackedViewportListeners?.restore();
  trackedViewportListeners = null;
  restoreWindowProperties();
  mediaQueryLists.length = 0;
});

describe("formFactorForWidth breakpoints", () => {
  test("maps widths at and around each rem threshold", () => {
    for (const { widthRem, factor } of BREAKPOINT_CASES) {
      expect(formFactorForWidth(widthRem)).toBe(factor);
    }
  });

  test("covers the whole FormFactor union", () => {
    const covered = new Set(BREAKPOINT_CASES.map(({ factor }) => factor));
    expect([...covered].sort()).toEqual([...CONTRACT_FACTORS].sort());
  });
});

describe("useFormFactor", () => {
  test("starts from the current viewport", () => {
    setViewportWidth(63.99);

    const view = renderDom(<FormFactorProbe />);

    expect(readFactor(view)).toBe("medium");
  });

  test("updates as the viewport crosses breakpoints", () => {
    setViewportWidth(30);
    const view = renderDom(<FormFactorProbe />);
    expect(readFactor(view)).toBe("compact");

    changeViewport(47.99);
    expect(readFactor(view)).toBe("compact");

    changeViewport(48);
    expect(readFactor(view)).toBe("medium");

    changeViewport(63.99);
    expect(readFactor(view)).toBe("medium");

    changeViewport(64);
    expect(readFactor(view)).toBe("expanded");

    changeViewport(30);
    expect(readFactor(view)).toBe("compact");

    changeViewport(120);
    expect(readFactor(view)).toBe("expanded");
  });

  test("unregisters its viewport subscription on unmount", () => {
    setViewportWidth(48);
    const view = renderDom(<FormFactorProbe />);

    expect(readFactor(view)).toBe("medium");
    expect(viewportSubscriptions()).toBeGreaterThan(0);

    view.unmount();

    expect(viewportSubscriptions()).toBe(0);
  });

  test("uses the viewport width, not the user agent", () => {
    withUserAgent(MOBILE_UA, () => {
      setViewportWidth(120);
      const wide = renderDom(<FormFactorProbe />);
      expect(readFactor(wide)).toBe("expanded");
      wide.unmount();
    });

    withUserAgent(DESKTOP_UA, () => {
      setViewportWidth(30);
      const narrow = renderDom(<FormFactorProbe />);
      expect(readFactor(narrow)).toBe("compact");
      narrow.unmount();
    });
  });
});

describe("FormFactorBoundary", () => {
  test("renders only the mobile node at compact widths", () => {
    setViewportWidth(30);
    const view = renderBoundary();

    expect(view.queryByTestId("boundary-mobile")).not.toBeNull();
    expect(view.queryByTestId("boundary-tablet")).toBeNull();
    expect(view.queryByTestId("boundary-desktop")).toBeNull();
  });

  test("renders the tablet node at medium widths", () => {
    setViewportWidth(48);
    const view = renderBoundary();

    expect(view.queryByTestId("boundary-tablet")).not.toBeNull();
    expect(view.queryByTestId("boundary-mobile")).toBeNull();
    expect(view.queryByTestId("boundary-desktop")).toBeNull();
  });

  test("falls back to the mobile node at medium widths without a tablet", () => {
    setViewportWidth(63.99);
    const view = renderBoundaryWithoutTablet();

    expect(view.queryByTestId("boundary-mobile")).not.toBeNull();
    expect(view.queryByTestId("boundary-tablet")).toBeNull();
    expect(view.queryByTestId("boundary-desktop")).toBeNull();
  });

  test("renders only the desktop node at expanded widths", () => {
    setViewportWidth(64);
    const view = renderBoundary();

    expect(view.queryByTestId("boundary-desktop")).not.toBeNull();
    expect(view.queryByTestId("boundary-mobile")).toBeNull();
    expect(view.queryByTestId("boundary-tablet")).toBeNull();
  });

  test("swaps branches when the viewport crosses a breakpoint", () => {
    setViewportWidth(30);
    const view = renderBoundary();
    expect(view.queryByTestId("boundary-mobile")).not.toBeNull();

    changeViewport(120);

    expect(view.queryByTestId("boundary-desktop")).not.toBeNull();
    expect(view.queryByTestId("boundary-mobile")).toBeNull();
  });
});
