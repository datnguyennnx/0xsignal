/// <reference types="bun-types" />
import "../../../test/setup";
import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from "bun:test";
import { fireEvent, waitFor, within } from "@testing-library/react";
import { useState, type ReactNode } from "react";

import { cleanup, renderDom } from "../../../test/render";

import {
  MobileSheet,
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  type SheetDetent,
  type SheetSide,
} from "./sheet";

const SIDES = ["top", "right", "bottom", "left"] as const satisfies readonly SheetSide[];

const reducedMotion = { matches: false };

function createMediaQueryList(media: string): MediaQueryList {
  return {
    media,
    matches: media.includes("prefers-reduced-motion: reduce") ? reducedMotion.matches : false,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  } as unknown as MediaQueryList;
}

const body = () => within(document.body);

function presentationRoot(presentation: string): HTMLElement {
  const root = document.querySelector<HTMLElement>(`[data-presentation="${presentation}"]`);
  if (root === null) throw new Error(`missing [data-presentation="${presentation}"]`);
  return root;
}

function SheetExample({ side = "right" }: { readonly side?: SheetSide }) {
  return (
    <Sheet open>
      <SheetContent side={side}>
        <SheetHeader>
          <SheetTitle>Sheet title</SheetTitle>
          <SheetDescription>Sheet description</SheetDescription>
        </SheetHeader>
        <SheetFooter>
          <SheetClose>Cancel</SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

async function sheetDialog(): Promise<HTMLElement> {
  return waitFor(() => body().getByRole("dialog", { name: "Sheet title" }));
}

interface MobileSheetHarnessProps {
  readonly initiallyOpen?: boolean;
  readonly detent?: SheetDetent;
  readonly dismissible?: boolean;
  readonly footer?: ReactNode;
  readonly onOpenChange?: (open: boolean) => void;
}

function MobileSheetHarness({
  initiallyOpen = true,
  detent = "large",
  dismissible,
  footer,
  onOpenChange,
}: MobileSheetHarnessProps) {
  const [open, setOpen] = useState(initiallyOpen);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open sheet
      </button>
      <MobileSheet
        open={open}
        title="Bottom title"
        description="Bottom description"
        detent={detent}
        onOpenChange={(next) => {
          setOpen(next);
          onOpenChange?.(next);
        }}
        {...(dismissible === undefined ? {} : { dismissible })}
        {...(footer === undefined ? {} : { footer })}
      >
        <button type="button">Action</button>
      </MobileSheet>
    </>
  );
}

const dragClock = { now: 1_000 };
const realNow = performance.now.bind(performance);

function advanceDragClock(ms: number): void {
  dragClock.now += ms;
}

function stubSheetHeight(sheet: HTMLElement, height: number): void {
  sheet.getBoundingClientRect = () =>
    ({
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      right: 0,
      bottom: height,
      width: 0,
      height,
      toJSON: () => ({}),
    }) as DOMRect;
}

function translateY(sheet: HTMLElement): number {
  const match = /translateY\((-?[\d.]+)px\)/.exec(sheet.style.transform);
  return match === null ? 0 : Number(match[1]);
}

interface PointerInit {
  readonly clientY: number;
  readonly clientX?: number;
  readonly pointerId?: number;
}

function pointer(
  node: HTMLElement,
  type: "pointerdown" | "pointermove" | "pointerup" | "pointercancel",
  init: PointerInit,
): void {
  const eventInit = {
    button: 0,
    clientX: init.clientX ?? 0,
    clientY: init.clientY,
    pointerId: init.pointerId ?? 1,
  };
  if (type === "pointerdown") fireEvent.pointerDown(node, eventInit);
  else if (type === "pointermove") fireEvent.pointerMove(node, eventInit);
  else if (type === "pointerup") fireEvent.pointerUp(node, eventInit);
  else fireEvent.pointerCancel(node, eventInit);
}

function dragHandle(sheet: HTMLElement): HTMLElement {
  return sheet.querySelector<HTMLElement>("[data-sheet-drag-handle]")!;
}

describe("ui/sheet", () => {
  test("renders every side with the sheet slots on the overlay glass", async () => {
    for (const side of SIDES) {
      const view = renderDom(<SheetExample side={side} />);
      const dialog = await sheetDialog();

      expect(dialog.dataset.slot).toBe("sheet-content");
      expect(dialog.dataset.side).toBe(side);
      expect(dialog.dataset.role).toBe("overlay");
      expect(dialog.dataset.material).toBe("thick");
      expect(dialog.dataset.elevation).toBe("2");
      expect(dialog.querySelector('[data-slot="sheet-header"]')).not.toBeNull();
      expect(dialog.querySelector('[data-slot="sheet-footer"]')).not.toBeNull();
      expect(within(dialog).getByText("Sheet description")).toBeDefined();
      expect(within(dialog).getByRole("button", { name: "Close" })).toBeDefined();

      const overlay = document.querySelector<HTMLElement>('[data-slot="sheet-overlay"]');
      expect(overlay?.className).toContain("scrim");

      view.unmount();
    }
  });

  test("the bottom side owns safe area, rounding and internal scrolling", async () => {
    const view = renderDom(<SheetExample side="bottom" />);
    const dialog = await sheetDialog();

    expect(dialog.dataset.glass).toBe("thick");
    expect(dialog.className).toContain("pb-[env(safe-area-inset-bottom)]");
    expect(dialog.className).toContain("rounded-t-[var(--radius-overlay)]");
    expect(dialog.className).toContain("max-h-[85dvh]");
    expect(dialog.className).toContain("overflow-y-auto");

    view.unmount();
  });

  test("SheetClose closes through the root onOpenChange", async () => {
    const onOpenChange = mock((_open: boolean) => {});
    const view = renderDom(
      <Sheet open onOpenChange={onOpenChange}>
        <SheetContent side="right">
          <SheetHeader>
            <SheetTitle>Sheet title</SheetTitle>
          </SheetHeader>
          <SheetClose>Cancel</SheetClose>
        </SheetContent>
      </Sheet>,
    );

    const dialog = await sheetDialog();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(onOpenChange.mock.calls[0]?.[0]).toBe(false);

    view.unmount();
  });
});

describe("MobileSheet", () => {
  test("stamps the typed sheet id on the surface", () => {
    const view = renderDom(
      <MobileSheet open title="Bottom title" sheet="leverage">
        <button type="button">Action</button>
      </MobileSheet>,
    );

    expect(presentationRoot("sheet").dataset.sheet).toBe("leverage");
    view.unmount();
  });

  test("keeps detents, drag handle, safe area, glass and reduced motion", () => {
    reducedMotion.matches = true;
    const view = renderDom(
      <MobileSheetHarness detent="large" footer={<button type="button">Done</button>} />,
    );
    const sheet = presentationRoot("sheet");
    const header = sheet.querySelector<HTMLElement>("[data-sheet-header]");
    const scrollBody = sheet.querySelector<HTMLElement>("[data-sheet-body]");

    expect(sheet.dataset.detent).toBe("large");
    expect(sheet.dataset.role).toBe("overlay");
    expect(sheet.dataset.material).toBe("thick");
    expect(sheet.dataset.glass).toBe("thick");
    expect(sheet.dataset.reducedMotion).toBe("true");
    expect(sheet.className).toContain("h-fit");
    expect(sheet.className).toContain("pb-[env(safe-area-inset-bottom)]");
    expect(sheet.className).toContain("rounded-t-[var(--radius-overlay)]");
    expect(sheet.className).toContain("max-h-[88dvh]");
    expect(sheet.querySelector("[data-sheet-drag-handle]")).not.toBeNull();
    expect(within(sheet).getByText("Bottom description")).toBeDefined();
    expect(body().getByRole("button", { name: "Close" })).toBeDefined();
    expect(header?.className).toContain("sticky");
    expect(header?.className).toContain("touch-none");
    expect(header?.nextElementSibling).toBe(scrollBody);
    expect(scrollBody?.className).toContain("overflow-y-auto");
    expect(scrollBody?.contains(header)).toBe(false);
    expect(sheet.querySelector("[data-sheet-footer]")).not.toBeNull();

    view.unmount();
    reducedMotion.matches = false;
    renderDom(<MobileSheetHarness detent="full" />);
    expect(presentationRoot("sheet").dataset.detent).toBe("full");
    expect(presentationRoot("sheet").className).toContain("h-[100dvh]");
    expect(presentationRoot("sheet").querySelector("[data-sheet-body]")?.className).toContain(
      "flex-1",
    );
  });

  test("locks body and mobile scroll, traps focus and restores both on Escape", async () => {
    document.body.style.overflow = "scroll";
    const scroller = document.createElement("div");
    scroller.dataset.mobileScroll = "";
    scroller.style.overflow = "auto";
    document.body.append(scroller);

    const view = renderDom(<MobileSheetHarness initiallyOpen={false} />);
    const opener = body().getByRole("button", { name: "Open sheet" });
    opener.focus();
    fireEvent.click(opener);

    const sheet = presentationRoot("sheet");
    expect(sheet.contains(document.activeElement)).toBe(true);
    expect(document.body.style.overflow).toBe("hidden");
    expect(scroller.style.overflow).toBe("hidden");

    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    await waitFor(() => {
      expect(document.querySelector('[data-presentation="sheet"]')).toBeNull();
    });
    expect(document.activeElement).toBe(opener);
    expect(document.body.style.overflow).toBe("scroll");
    expect(scroller.style.overflow).toBe("auto");

    scroller.remove();
    view.unmount();
  });

  test("dismissible={false} ignores Escape and the backdrop but keeps the close control", () => {
    const onOpenChange = mock((_open: boolean) => {});
    const view = renderDom(<MobileSheetHarness dismissible={false} onOpenChange={onOpenChange} />);
    const sheet = presentationRoot("sheet");

    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    fireEvent.click(document.querySelector<HTMLElement>("[data-overlay-backdrop]")!);
    expect(onOpenChange).not.toHaveBeenCalled();

    fireEvent.click(within(sheet).getByRole("button", { name: "Close" }));
    expect(onOpenChange.mock.calls[0]?.[0]).toBe(false);

    view.unmount();
  });

  test("dragging the handle past the dismiss threshold requests a close", () => {
    const onOpenChange = mock((_open: boolean) => {});
    const view = renderDom(<MobileSheetHarness onOpenChange={onOpenChange} />);
    const sheet = presentationRoot("sheet");
    const handle = dragHandle(sheet);

    pointer(handle, "pointerdown", { clientY: 0 });
    pointer(handle, "pointermove", { clientY: 96 });
    pointer(handle, "pointerup", { clientY: 96 });

    expect(onOpenChange.mock.calls[0]?.[0]).toBe(false);
    view.unmount();
  });

  test("dismissible={false} disables the drag dismissal and the drag itself", () => {
    const onOpenChange = mock((_open: boolean) => {});
    const view = renderDom(<MobileSheetHarness dismissible={false} onOpenChange={onOpenChange} />);
    const sheet = presentationRoot("sheet");
    const handle = dragHandle(sheet);

    pointer(handle, "pointerdown", { clientY: 0 });
    pointer(handle, "pointermove", { clientY: 96 });
    pointer(handle, "pointerup", { clientY: 96 });

    expect(sheet.style.transform).toBe("");
    expect(onOpenChange).not.toHaveBeenCalled();
    view.unmount();
  });

  test("follows the pointer 1:1 from the handle and settles with the spring token", () => {
    const onOpenChange = mock((_open: boolean) => {});
    const view = renderDom(<MobileSheetHarness onOpenChange={onOpenChange} />);
    const sheet = presentationRoot("sheet");
    stubSheetHeight(sheet, 400);
    const handle = dragHandle(sheet);

    advanceDragClock(100);
    pointer(handle, "pointerdown", { clientY: 400 });
    expect(translateY(sheet)).toBe(0);
    expect(sheet.style.transitionProperty).toBe("none");

    advanceDragClock(50);
    pointer(handle, "pointermove", { clientY: 440 });
    expect(translateY(sheet)).toBe(40);

    advanceDragClock(400);
    pointer(handle, "pointerup", { clientY: 440 });

    expect(onOpenChange).not.toHaveBeenCalled();
    expect(sheet.style.transitionProperty).toBe("transform");
    expect(sheet.style.transitionDuration).toBe("260ms");
    expect(sheet.style.transitionTimingFunction).toBe("var(--spring-snap)");
    expect(translateY(sheet)).toBe(0);
    view.unmount();
  });

  test("rubber-bands past the dismiss zone but keeps following, then dismisses on distance", () => {
    const onOpenChange = mock((_open: boolean) => {});
    const view = renderDom(<MobileSheetHarness onOpenChange={onOpenChange} />);
    const sheet = presentationRoot("sheet");
    stubSheetHeight(sheet, 400);
    const handle = dragHandle(sheet);

    pointer(handle, "pointerdown", { clientY: 100 });
    advanceDragClock(16);
    pointer(handle, "pointermove", { clientY: 500 });

    expect(translateY(sheet)).toBeGreaterThan(100);
    expect(translateY(sheet)).toBeLessThan(400);

    advanceDragClock(400);
    pointer(handle, "pointerup", { clientY: 500 });
    expect(onOpenChange.mock.calls[0]?.[0]).toBe(false);
    view.unmount();
  });

  test("rubber-bands upward beyond the resting position and settles back", () => {
    const onOpenChange = mock((_open: boolean) => {});
    const view = renderDom(<MobileSheetHarness onOpenChange={onOpenChange} />);
    const sheet = presentationRoot("sheet");
    stubSheetHeight(sheet, 400);
    const handle = dragHandle(sheet);

    pointer(handle, "pointerdown", { clientY: 300 });
    pointer(handle, "pointermove", { clientY: 200 });

    expect(translateY(sheet)).toBeLessThan(0);
    expect(translateY(sheet)).toBeGreaterThan(-100);

    advanceDragClock(400);
    pointer(handle, "pointerup", { clientY: 200 });
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(translateY(sheet)).toBe(0);
    view.unmount();
  });

  test("dismisses on a downward flick below the distance threshold", () => {
    const onOpenChange = mock((_open: boolean) => {});
    const view = renderDom(<MobileSheetHarness onOpenChange={onOpenChange} />);
    const sheet = presentationRoot("sheet");
    stubSheetHeight(sheet, 400);
    const handle = dragHandle(sheet);

    pointer(handle, "pointerdown", { clientY: 300 });
    advanceDragClock(16);
    pointer(handle, "pointermove", { clientY: 340 });
    advanceDragClock(16);
    pointer(handle, "pointerup", { clientY: 340 });

    expect(onOpenChange.mock.calls[0]?.[0]).toBe(false);
    view.unmount();
  });

  test("grabs the live presentation value without jumping and keeps the grab offset", () => {
    const view = renderDom(<MobileSheetHarness />);
    const sheet = presentationRoot("sheet");
    stubSheetHeight(sheet, 400);
    const handle = dragHandle(sheet);

    sheet.style.transform = "translateY(24px)";
    pointer(handle, "pointerdown", { clientY: 500 });
    expect(translateY(sheet)).toBe(24);
    expect(sheet.style.transitionProperty).toBe("none");

    pointer(handle, "pointermove", { clientY: 530 });
    expect(translateY(sheet)).toBe(54);

    advanceDragClock(400);
    pointer(handle, "pointerup", { clientY: 530 });
    expect(translateY(sheet)).toBe(0);

    pointer(handle, "pointerdown", { clientY: 40 });
    pointer(handle, "pointermove", { clientY: 70 });
    expect(translateY(sheet)).toBe(30);
    view.unmount();
  });

  test("leaves the scroll body native and ignores gestures that start there", () => {
    const onOpenChange = mock((_open: boolean) => {});
    const view = renderDom(<MobileSheetHarness onOpenChange={onOpenChange} />);
    const sheet = presentationRoot("sheet");
    stubSheetHeight(sheet, 400);
    const body = sheet.querySelector<HTMLElement>("[data-sheet-body]")!;

    pointer(body, "pointerdown", { clientY: 100 });
    pointer(body, "pointermove", { clientY: 400 });
    pointer(body, "pointerup", { clientY: 400 });

    expect(sheet.style.transform).toBe("");
    expect(onOpenChange).not.toHaveBeenCalled();
    view.unmount();
  });

  test("blocks the drag while the scroll body is scrolled", () => {
    const onOpenChange = mock((_open: boolean) => {});
    const view = renderDom(<MobileSheetHarness onOpenChange={onOpenChange} />);
    const sheet = presentationRoot("sheet");
    stubSheetHeight(sheet, 400);
    const body = sheet.querySelector<HTMLElement>("[data-sheet-body]")!;
    const handle = dragHandle(sheet);

    body.scrollTop = 48;
    pointer(handle, "pointerdown", { clientY: 100 });
    pointer(handle, "pointermove", { clientY: 400 });
    pointer(handle, "pointerup", { clientY: 400 });

    expect(sheet.style.transform).toBe("");
    expect(onOpenChange).not.toHaveBeenCalled();
    view.unmount();
  });

  test("drags from the header area but not from controls inside it", () => {
    const onOpenChange = mock((_open: boolean) => {});
    const view = renderDom(<MobileSheetHarness onOpenChange={onOpenChange} />);
    const sheet = presentationRoot("sheet");
    stubSheetHeight(sheet, 400);
    const header = sheet.querySelector<HTMLElement>("[data-sheet-header]")!;
    const title = within(header).getByText("Bottom title");

    pointer(title, "pointerdown", { clientY: 700 });
    pointer(title, "pointermove", { clientY: 740 });
    expect(translateY(sheet)).toBe(40);

    advanceDragClock(400);
    pointer(title, "pointerup", { clientY: 740 });
    expect(onOpenChange).not.toHaveBeenCalled();
    const settled = sheet.style.transform;

    const close = within(header).getByRole("button", { name: "Close" });
    pointer(close, "pointerdown", { clientY: 700 });
    pointer(close, "pointermove", { clientY: 800 });
    pointer(close, "pointerup", { clientY: 800 });
    expect(sheet.style.transform).toBe(settled);
    view.unmount();
  });

  test("ignores a second pointer while a drag is live", () => {
    const view = renderDom(<MobileSheetHarness />);
    const sheet = presentationRoot("sheet");
    stubSheetHeight(sheet, 400);
    const handle = dragHandle(sheet);

    pointer(handle, "pointerdown", { clientY: 200, pointerId: 1 });
    pointer(handle, "pointerdown", { clientY: 300, pointerId: 2 });
    pointer(handle, "pointermove", { clientY: 260, pointerId: 2 });
    expect(translateY(sheet)).toBe(0);

    pointer(handle, "pointermove", { clientY: 240, pointerId: 1 });
    expect(translateY(sheet)).toBe(40);
    view.unmount();
  });

  test("settles without a transform animation under reduced motion", () => {
    reducedMotion.matches = true;
    const onOpenChange = mock((_open: boolean) => {});
    const view = renderDom(<MobileSheetHarness onOpenChange={onOpenChange} />);
    const sheet = presentationRoot("sheet");
    stubSheetHeight(sheet, 400);
    const handle = dragHandle(sheet);

    pointer(handle, "pointerdown", { clientY: 400 });
    pointer(handle, "pointermove", { clientY: 440 });
    expect(translateY(sheet)).toBe(40);

    pointer(handle, "pointerup", { clientY: 440 });
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(sheet.style.transitionProperty).toBe("none");
    expect(sheet.style.transform).toBe("");
    view.unmount();
  });

  test("marks reduced motion only when the preference matches", () => {
    reducedMotion.matches = false;
    const view = renderDom(<MobileSheetHarness />);
    expect(Object.hasOwn(presentationRoot("sheet").dataset, "reducedMotion")).toBe(false);

    view.unmount();
    reducedMotion.matches = true;
    renderDom(<MobileSheetHarness />);
    expect(presentationRoot("sheet").dataset.reducedMotion).toBe("true");
  });
});

let nowSpy: { mockRestore: () => void } | null = null;
const originalMatchMedia = Object.getOwnPropertyDescriptor(window, "matchMedia");

beforeEach(() => {
  reducedMotion.matches = false;
  document.body.style.overflow = "";
  dragClock.now = 1_000;
  nowSpy = spyOn(performance, "now").mockImplementation(() => realNow() + dragClock.now);
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string): MediaQueryList => createMediaQueryList(query),
  });
});

afterEach(() => {
  cleanup();
  nowSpy?.mockRestore();
  nowSpy = null;
  reducedMotion.matches = false;
  document.body.style.overflow = "";
  if (originalMatchMedia === undefined) Reflect.deleteProperty(window, "matchMedia");
  else Object.defineProperty(window, "matchMedia", originalMatchMedia);
  document.querySelectorAll("[data-mobile-scroll]").forEach((node) => {
    node.remove();
  });
});
