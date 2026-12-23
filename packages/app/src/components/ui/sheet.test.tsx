/// <reference types="bun-types" />
import "../../../test/setup";
import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from "bun:test";
import { act, fireEvent, waitFor, within } from "@testing-library/react";
import { useEffect, useState, type ReactNode } from "react";

import { cleanup, renderDom } from "../../../test/render";
import { dragVelocity, nearestDetent, projectMomentum } from "../../lib/motion/drag";
import { createOverlayMotion } from "../../lib/motion/overlay-motion";
import { useKeyboardInset } from "../overlays/sheet-contract";

import { Dialog, DialogContent, DialogTitle } from "./dialog";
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
const mediaEvents = {
  created: 0,
  added: 0,
  removed: 0,
  listeners: new Set<() => void>(),
};

function createMediaQueryList(media: string): MediaQueryList {
  mediaEvents.created += 1;
  const reduced = media.includes("prefers-reduced-motion: reduce");
  return {
    media,
    get matches() {
      return reduced ? reducedMotion.matches : false;
    },
    onchange: null,
    addEventListener: (type: string, listener: () => void) => {
      if (!reduced || type !== "change") return;
      mediaEvents.added += 1;
      mediaEvents.listeners.add(listener);
    },
    removeEventListener: (type: string, listener: () => void) => {
      if (!reduced || type !== "change") return;
      mediaEvents.removed += 1;
      mediaEvents.listeners.delete(listener);
    },
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  } as unknown as MediaQueryList;
}

function installViewport(initialHeight: number) {
  const heightDescriptor = Object.getOwnPropertyDescriptor(window, "innerHeight");
  const viewportDescriptor = Object.getOwnPropertyDescriptor(window, "visualViewport");
  const listeners = new Map<string, Set<() => void>>();
  const added = new Map<string, number>();
  const removed = new Map<string, number>();
  const viewport = {
    height: initialHeight,
    offsetTop: 0,
    addEventListener: (type: string, listener: () => void): void => {
      added.set(type, (added.get(type) ?? 0) + 1);
      const set = listeners.get(type) ?? new Set<() => void>();
      set.add(listener);
      listeners.set(type, set);
    },
    removeEventListener: (type: string, listener: () => void): void => {
      removed.set(type, (removed.get(type) ?? 0) + 1);
      listeners.get(type)?.delete(listener);
    },
  };
  Object.defineProperty(window, "innerHeight", { configurable: true, writable: true, value: 800 });
  Object.defineProperty(window, "visualViewport", {
    configurable: true,
    writable: true,
    value: viewport as unknown as VisualViewport,
  });
  return {
    listeners,
    added,
    removed,
    setHeight: (height: number) => {
      viewport.height = height;
    },
    emit: (type: "resize" | "scroll") => {
      for (const listener of listeners.get(type) ?? []) listener();
    },
    restore: () => {
      if (heightDescriptor === undefined) Reflect.deleteProperty(window, "innerHeight");
      else Object.defineProperty(window, "innerHeight", heightDescriptor);
      if (viewportDescriptor === undefined) Reflect.deleteProperty(window, "visualViewport");
      else Object.defineProperty(window, "visualViewport", viewportDescriptor);
    },
  };
}

function InsetProbe({ onRender }: { readonly onRender?: () => void }) {
  const inset = useKeyboardInset();
  useEffect(() => {
    onRender?.();
  });
  return <output data-inset-probe="">{inset}</output>;
}

const body = () => within(document.body);

function presentationRoot(presentation: string): HTMLElement {
  const root = document.querySelector<HTMLElement>(`[data-presentation="${presentation}"]`);
  if (root === null) throw new Error(`missing [data-presentation="${presentation}"]`);
  return root;
}

function dialogLayer(node: HTMLElement): { token: string; offset: number } {
  const match = /var\((--z-(?:scrim|modal))\) \+ (\d+)/.exec(node.style.zIndex);
  if (match === null) throw new Error(`missing dialog layer: ${node.style.zIndex}`);
  return { token: match[1] ?? "", offset: Number(match[2]) };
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

function expectNoCloseControl(scope: HTMLElement): void {
  expect(within(scope).queryByRole("button", { name: /^close$/i })).toBeNull();
  expect(scope.querySelector('[aria-label="Close"]')).toBeNull();
  expect(scope.querySelector('[data-slot="sheet-header-close"]')).toBeNull();
}

interface MobileSheetHarnessProps {
  readonly initiallyOpen?: boolean;
  readonly detent?: SheetDetent;
  readonly dismissible?: boolean;
  readonly footer?: ReactNode;
  readonly headerAction?: ReactNode;
  readonly onBack?: () => void;
  readonly backLabel?: string;
  readonly onOpenChange?: (open: boolean) => void;
}

function MobileSheetHarness({
  initiallyOpen = true,
  detent = "large",
  dismissible,
  footer,
  headerAction,
  onBack,
  backLabel,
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
        {...(headerAction === undefined ? {} : { headerAction })}
        {...(onBack === undefined ? {} : { onBack })}
        {...(backLabel === undefined ? {} : { backLabel })}
      >
        <button type="button">Action</button>
      </MobileSheet>
    </>
  );
}

function SheetDialogHarness({
  onSheetOpenChange,
  onDialogOpenChange,
}: {
  readonly onSheetOpenChange?: (open: boolean) => void;
  readonly onDialogOpenChange?: (open: boolean) => void;
}) {
  const [dialogOpen, setDialogOpen] = useState(true);

  return (
    <MobileSheet
      open
      title="Sheet title"
      {...(onSheetOpenChange === undefined ? {} : { onOpenChange: onSheetOpenChange })}
    >
      <button type="button">Sheet action</button>
      <Dialog
        open={dialogOpen}
        onOpenChange={(next) => {
          setDialogOpen(next);
          onDialogOpenChange?.(next);
        }}
      >
        <DialogContent layout="workspace">
          <DialogTitle>Nested overlay</DialogTitle>
          <button type="button">Nested action</button>
        </DialogContent>
      </Dialog>
    </MobileSheet>
  );
}

function ProgrammaticCloseHarness() {
  const [open, setOpen] = useState(true);

  return (
    <>
      <button type="button" onClick={() => setOpen(false)}>
        Close from code
      </button>
      <MobileSheet open={open} title="Code close" onOpenChange={setOpen}>
        <button type="button">Action</button>
      </MobileSheet>
    </>
  );
}

function DirtySheetHarness() {
  const [open, setOpen] = useState(true);
  const [dirty, setDirty] = useState(false);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open dirty sheet
      </button>
      <button type="button" onClick={() => setDirty(true)}>
        Mark dirty
      </button>
      <MobileSheet
        open={open}
        title="Dirty title"
        onOpenChange={setOpen}
        shouldBlockClose={() => dirty}
      >
        <input aria-label="Draft" defaultValue="" />
        <button type="button">Action</button>
      </MobileSheet>
    </>
  );
}

function NestedHistoryHarness() {
  const [parentOpen, setParentOpen] = useState(true);
  const [childOpen, setChildOpen] = useState(true);

  return (
    <MobileSheet open={parentOpen} title="Back parent" onOpenChange={setParentOpen}>
      <button type="button">Parent action</button>
      <MobileSheet open={childOpen} title="Back child" onOpenChange={setChildOpen}>
        <button type="button">Child action</button>
      </MobileSheet>
    </MobileSheet>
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
  test("renders every side with the sheet slots on the solid overlay", async () => {
    for (const side of SIDES) {
      const view = renderDom(<SheetExample side={side} />);
      const dialog = await sheetDialog();

      expect(dialog.dataset.slot).toBe("sheet-content");
      expect(dialog.dataset.side).toBe(side);
      expect(dialog.dataset.role).toBe("overlay");
      expect(dialog.dataset.light).toBe("true");
      expect("material" in dialog.dataset).toBe(false);
      expect("elevation" in dialog.dataset).toBe(false);
      expect("glass" in dialog.dataset).toBe(false);
      expect(dialog.querySelector('[data-slot="sheet-header"]')).not.toBeNull();
      expect(dialog.querySelector('[data-slot="sheet-footer"]')).not.toBeNull();
      expect(within(dialog).getByText("Sheet description")).toBeDefined();
      expectNoCloseControl(dialog);

      const overlay = document.querySelector<HTMLElement>('[data-slot="sheet-overlay"]');
      expect(overlay?.className).toContain("scrim");

      view.unmount();
    }
  });

  test("the bottom side owns safe area, rounding and internal scrolling", async () => {
    const view = renderDom(<SheetExample side="bottom" />);
    const dialog = await sheetDialog();

    expect("glass" in dialog.dataset).toBe(false);
    expect(dialog.className).toContain("pb-[env(safe-area-inset-bottom)]");
    expect(dialog.className).toContain("rounded-t-[var(--radius-overlay)]");
    expect(dialog.className).toContain("max-h-[85dvh]");
    expect(dialog.className).toContain("overflow-y-auto");
    expectNoCloseControl(dialog);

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

  test("keeps detents, drag handle, safe area, solid surface and reduced motion", () => {
    reducedMotion.matches = true;
    const view = renderDom(
      <MobileSheetHarness detent="large" footer={<button type="button">Done</button>} />,
    );
    const sheet = presentationRoot("sheet");
    const header = sheet.querySelector<HTMLElement>("[data-sheet-header]");
    const scrollBody = sheet.querySelector<HTMLElement>("[data-sheet-body]");

    expect(sheet.dataset.detent).toBe("large");
    expect(sheet.dataset.role).toBe("overlay");
    expect(sheet.dataset.light).toBe("true");
    expect("material" in sheet.dataset).toBe(false);
    expect("elevation" in sheet.dataset).toBe(false);
    expect("glass" in sheet.dataset).toBe(false);
    expect(sheet.dataset.reducedMotion).toBe("true");
    expect(sheet.className).toContain("h-auto");
    expect(sheet.className).toContain("pb-[env(safe-area-inset-bottom)]");
    expect(sheet.className).toContain("rounded-t-[var(--radius-overlay)]");
    expect(sheet.className).toContain("max-h-[80dvh]");
    expect(sheet.querySelector("[data-sheet-drag-handle]")).not.toBeNull();
    expect(within(sheet).getByText("Bottom description")).toBeDefined();
    expectNoCloseControl(sheet);
    expect(header?.className).toContain("sticky");
    expect(header?.className).toContain("touch-none");
    expect(header?.nextElementSibling).toBe(scrollBody);
    expect(scrollBody?.className).toContain("overflow-y-auto");
    expect(scrollBody?.contains(header)).toBe(false);
    expect(sheet.querySelector("[data-sheet-footer]")).not.toBeNull();

    view.unmount();
    reducedMotion.matches = false;
    renderDom(<MobileSheetHarness detent="full" />);
    const full = presentationRoot("sheet");
    expect(full.dataset.detent).toBe("full");
    expect(full.className).toContain("h-auto");
    expect(full.className).toContain("max-h-[80dvh]");
    expect(full.querySelector("[data-sheet-body]")?.className).toContain("flex-1");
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
    await act(async () => {
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => resolve());
      });
    });
    expect(document.querySelector('[data-presentation="sheet"]')).toBeNull();
    expect(document.activeElement).toBe(opener);
    expect(document.body.style.overflow).toBe("scroll");
    expect(scroller.style.overflow).toBe("auto");

    scroller.remove();
    view.unmount();
  });

  test("dismisses through the backdrop scrim when dismissible", () => {
    const onOpenChange = mock((_open: boolean) => {});
    const view = renderDom(<MobileSheetHarness onOpenChange={onOpenChange} />);
    const sheet = presentationRoot("sheet");

    expectNoCloseControl(sheet);
    fireEvent.click(document.querySelector<HTMLElement>("[data-overlay-backdrop]")!);
    expect(onOpenChange.mock.calls[0]?.[0]).toBe(false);

    view.unmount();
  });

  test("a dialog inside the sheet stacks above it with a rendered scrim", async () => {
    const onSheetOpenChange = mock((_open: boolean) => {});
    const onDialogOpenChange = mock((_open: boolean) => {});
    const view = renderDom(
      <SheetDialogHarness
        onSheetOpenChange={onSheetOpenChange}
        onDialogOpenChange={onDialogOpenChange}
      />,
    );
    const sheet = presentationRoot("sheet");
    const dialog = await waitFor(() =>
      within(document.body).getByRole("dialog", { name: "Nested overlay" }),
    );
    const overlay = document.querySelector<HTMLElement>('[data-slot="dialog-overlay"]');

    expect(dialogLayer(sheet)).toEqual({ token: "--z-modal", offset: 0 });
    expect(overlay?.className).toContain("scrim");
    expect(overlay?.hidden).toBe(false);
    expect(dialogLayer(overlay!)).toEqual({ token: "--z-scrim", offset: 10 });
    expect(dialogLayer(dialog)).toEqual({ token: "--z-modal", offset: 10 });

    fireEvent.click(overlay!);
    expect(onDialogOpenChange.mock.calls[0]?.[0]).toBe(false);
    expect(onSheetOpenChange).not.toHaveBeenCalled();
    expect(document.querySelector('[data-presentation="sheet"]')).toBe(sheet);

    view.unmount();
  });

  test("Escape in a dialog inside the sheet closes only the dialog", async () => {
    const onSheetOpenChange = mock((_open: boolean) => {});
    const onDialogOpenChange = mock((_open: boolean) => {});
    const view = renderDom(
      <SheetDialogHarness
        onSheetOpenChange={onSheetOpenChange}
        onDialogOpenChange={onDialogOpenChange}
      />,
    );
    const sheet = presentationRoot("sheet");
    const dialog = await waitFor(() =>
      within(document.body).getByRole("dialog", { name: "Nested overlay" }),
    );

    fireEvent.keyDown(document.activeElement ?? dialog, { key: "Escape" });
    expect(onDialogOpenChange.mock.calls[0]?.[0]).toBe(false);
    expect(onSheetOpenChange).not.toHaveBeenCalled();
    expect(document.querySelector('[data-presentation="sheet"]')).toBe(sheet);

    view.unmount();
  });

  test("exits from the current value on the damped spring", () => {
    const onOpenChange = mock((_open: boolean) => {});
    const view = renderDom(<MobileSheetHarness onOpenChange={onOpenChange} />);
    const sheet = presentationRoot("sheet");
    stubSheetHeight(sheet, 400);
    const handle = dragHandle(sheet);

    expectNoCloseControl(sheet);
    pointer(handle, "pointerdown", { clientY: 0 });
    pointer(handle, "pointermove", { clientY: 160 });
    pointer(handle, "pointerup", { clientY: 160 });

    expect(onOpenChange.mock.calls[0]?.[0]).toBe(false);
    expect(sheet.style.transitionProperty).toBe("transform");
    expect(sheet.style.transitionTimingFunction).toBe("var(--spring-damped)");
    expect(translateY(sheet)).toBe(400);
    view.unmount();
  });

  test("mounts nothing while closed, so the exit alone owns the unmount", () => {
    const view = renderDom(<MobileSheetHarness initiallyOpen={false} />);

    expect(document.querySelector('[data-presentation="sheet"]')).toBeNull();
    view.unmount();
  });

  test("Tab wraps between the sheet controls and fails closed on an empty sheet", () => {
    const view = renderDom(
      <MobileSheet open title="Tab title">
        <button type="button">First action</button>
        <button type="button">Second action</button>
      </MobileSheet>,
    );
    const sheet = presentationRoot("sheet");
    const first = within(sheet).getByRole("button", { name: "First action" });
    const second = within(sheet).getByRole("button", { name: "Second action" });

    expect(document.activeElement).toBe(first);
    second.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(first);
    first.focus();
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(second);

    view.unmount();
  });

  test("dismissible={false} ignores Escape and the backdrop and shows no close control", () => {
    const onOpenChange = mock((_open: boolean) => {});
    const view = renderDom(<MobileSheetHarness dismissible={false} onOpenChange={onOpenChange} />);
    const sheet = presentationRoot("sheet");

    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    fireEvent.click(document.querySelector<HTMLElement>("[data-overlay-backdrop]")!);
    expect(onOpenChange).not.toHaveBeenCalled();
    expectNoCloseControl(sheet);

    view.unmount();
  });

  test("the mobile bottom sheet header renders no close control", () => {
    const view = renderDom(<MobileSheetHarness />);
    const sheet = presentationRoot("sheet");
    const header = sheet.querySelector<HTMLElement>("[data-sheet-header]")!;

    expectNoCloseControl(header);
    expect(within(sheet).getByText("Bottom title")).toBeDefined();

    view.unmount();
  });

  test("a caller header action renders in the header without adding a close control", () => {
    const view = renderDom(
      <MobileSheetHarness headerAction={<button type="button">Done</button>} />,
    );
    const header = presentationRoot("sheet").querySelector<HTMLElement>("[data-sheet-header]")!;

    expect(within(header).getByRole("button", { name: "Done" })).toBeDefined();
    expectNoCloseControl(header);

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
    expect(sheet.style.transitionTimingFunction).toBe("var(--spring-damped)");
    expect(sheet.style.transitionDuration).toMatch(/^[1-9]\d*ms$/);
    expect(sheet.style.transitionDuration).not.toBe("260ms");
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

  test("stays anchored to the bottom when dragged upward, then follows downward again", () => {
    const onOpenChange = mock((_open: boolean) => {});
    const view = renderDom(<MobileSheetHarness onOpenChange={onOpenChange} />);
    const sheet = presentationRoot("sheet");
    stubSheetHeight(sheet, 400);
    const handle = dragHandle(sheet);

    pointer(handle, "pointerdown", { clientY: 300 });
    pointer(handle, "pointermove", { clientY: 200 });

    expect(translateY(sheet)).toBe(0);

    pointer(handle, "pointermove", { clientY: 360 });
    expect(translateY(sheet)).toBe(60);

    advanceDragClock(400);
    pointer(handle, "pointerup", { clientY: 360 });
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
    const view = renderDom(
      <MobileSheetHarness
        onOpenChange={onOpenChange}
        headerAction={<button type="button">Header action</button>}
      />,
    );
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

    const action = within(header).getByRole("button", { name: "Header action" });
    pointer(action, "pointerdown", { clientY: 700 });
    pointer(action, "pointermove", { clientY: 800 });
    pointer(action, "pointerup", { clientY: 800 });
    expect(sheet.style.transform).toBe(settled);
    view.unmount();
  });

  test("puts an optional back step in the header, never in the scroll body", () => {
    const onBack = mock(() => {});
    const view = renderDom(<MobileSheetHarness onBack={onBack} backLabel="Back to indicators" />);
    const sheet = presentationRoot("sheet");
    const header = sheet.querySelector<HTMLElement>("[data-sheet-header]")!;
    const scrollBody = sheet.querySelector<HTMLElement>("[data-sheet-body]")!;

    const back = within(header).getByRole("button", { name: "Back to indicators" });
    expect(back.className).toContain("size-(--icon-btn)");
    expect(within(scrollBody).queryByRole("button", { name: /back/i })).toBeNull();

    fireEvent.click(back);
    expect(onBack).toHaveBeenCalledTimes(1);

    stubSheetHeight(sheet, 400);
    const title = within(header).getByText("Bottom title");
    pointer(title, "pointerdown", { clientY: 700 });
    pointer(title, "pointermove", { clientY: 740 });
    expect(translateY(sheet)).toBe(40);
    advanceDragClock(400);
    pointer(title, "pointerup", { clientY: 740 });
    const settled = sheet.style.transform;

    pointer(back, "pointerdown", { clientY: 700 });
    pointer(back, "pointermove", { clientY: 800 });
    pointer(back, "pointerup", { clientY: 800 });
    expect(sheet.style.transform).toBe(settled);
    view.unmount();

    renderDom(<MobileSheetHarness />);
    const plain = presentationRoot("sheet");
    expect(
      within(plain.querySelector<HTMLElement>("[data-sheet-header]")!).queryByRole("button", {
        name: /back/i,
      }),
    ).toBeNull();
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

  test("history back closes only the top sheet and never changes the route", async () => {
    const route = window.location.href;
    const view = renderDom(<NestedHistoryHarness />);

    expect(document.querySelector('[data-presentation="sheet"]')).not.toBeNull();

    await act(async () => {
      window.history.back();
    });

    const sheets = Array.from(
      document.querySelectorAll<HTMLElement>('[data-presentation="sheet"]'),
    );
    expect(sheets).toHaveLength(1);
    expect(sheets[0]?.textContent).toContain("Back parent");
    expect(window.location.href).toBe(route);

    view.unmount();
  });

  test("a programmatic close pops its own history entry", async () => {
    const view = renderDom(<ProgrammaticCloseHarness />);
    const state = window.history.state as Record<string, unknown> | null;
    const token = state?.["__0xsignalSheetLayer"];
    expect(typeof token).toBe("number");

    fireEvent.click(view.getByRole("button", { name: "Close from code" }));

    await waitFor(() => {
      const next = window.history.state as Record<string, unknown> | null;
      expect(next?.["__0xsignalSheetLayer"]).not.toBe(token);
    });
    expect(view.queryByRole("dialog")).toBeNull();
  });

  test("a dirty sheet blocks dismissal and keeps its input; a clean sheet closes", () => {
    const confirm = mock(() => false);
    const descriptor = Object.getOwnPropertyDescriptor(window, "confirm");
    Object.defineProperty(window, "confirm", {
      configurable: true,
      writable: true,
      value: confirm,
    });

    try {
      const dirtyView = renderDom(<DirtySheetHarness />);
      const sheet = presentationRoot("sheet");
      const input = within(sheet).getByLabelText("Draft") as HTMLInputElement;
      input.value = "edited";
      fireEvent.click(within(document.body).getByRole("button", { name: "Mark dirty" }));

      fireEvent.keyDown(sheet, { key: "Escape" });

      expect(confirm).toHaveBeenCalledTimes(1);
      expect(document.querySelector('[data-presentation="sheet"]')).not.toBeNull();
      expect(input.value).toBe("edited");
      dirtyView.unmount();

      confirm.mockClear();
      renderDom(<DirtySheetHarness />);
      fireEvent.keyDown(presentationRoot("sheet"), { key: "Escape" });

      expect(confirm).not.toHaveBeenCalled();
      expect(document.querySelector('[data-presentation="sheet"]')).toBeNull();
    } finally {
      if (descriptor === undefined) Reflect.deleteProperty(window, "confirm");
      else Object.defineProperty(window, "confirm", descriptor);
    }
  });

  test("the footer sits outside the scroll body and lifts above the keyboard overlay", () => {
    const heightDescriptor = Object.getOwnPropertyDescriptor(window, "innerHeight");
    const viewportDescriptor = Object.getOwnPropertyDescriptor(window, "visualViewport");
    const listeners = new Set<() => void>();
    const viewport = {
      height: 400,
      offsetTop: 0,
      addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
    };
    Object.defineProperty(window, "innerHeight", {
      configurable: true,
      writable: true,
      value: 800,
    });
    Object.defineProperty(window, "visualViewport", {
      configurable: true,
      writable: true,
      value: viewport as unknown as VisualViewport,
    });

    try {
      const view = renderDom(<MobileSheetHarness footer={<button type="button">Done</button>} />);
      const sheet = presentationRoot("sheet");
      const body = sheet.querySelector<HTMLElement>("[data-sheet-body]")!;
      const footer = sheet.querySelector<HTMLElement>("[data-sheet-footer]")!;

      expect(footer.parentElement).toBe(sheet);
      expect(body.nextElementSibling).toBe(footer);
      expect(body.contains(footer)).toBe(false);
      expect(sheet.className).toContain("pb-[env(safe-area-inset-bottom)]");
      expect(sheet.style.bottom).toBe("400px");
      expect(sheet.style.maxHeight).toBe("calc(100dvh - 400px)");

      view.unmount();
    } finally {
      if (heightDescriptor === undefined) Reflect.deleteProperty(window, "innerHeight");
      else Object.defineProperty(window, "innerHeight", heightDescriptor);
      if (viewportDescriptor === undefined) Reflect.deleteProperty(window, "visualViewport");
      else Object.defineProperty(window, "visualViewport", viewportDescriptor);
    }
  });

  test("a closed sheet attaches no viewport or reduced-motion listeners", () => {
    const viewport = installViewport(400);
    try {
      const view = renderDom(<MobileSheetHarness initiallyOpen={false} />);
      expect(document.querySelector('[data-presentation="sheet"]')).toBeNull();
      expect(viewport.added.size).toBe(0);
      expect(mediaEvents.created).toBe(0);
      expect(mediaEvents.added).toBe(0);
      view.unmount();
    } finally {
      cleanup();
      viewport.restore();
    }
  });

  test("open sheets share one visualViewport listener and follow inset changes together", () => {
    const viewport = installViewport(800);
    try {
      const first = renderDom(
        <MobileSheet open title="First sheet">
          <button type="button">First action</button>
        </MobileSheet>,
      );
      const second = renderDom(
        <MobileSheet open title="Second sheet">
          <button type="button">Second action</button>
        </MobileSheet>,
      );
      const sheets = Array.from(
        document.querySelectorAll<HTMLElement>('[data-presentation="sheet"]'),
      );
      expect(sheets).toHaveLength(2);
      expect(viewport.added.get("resize")).toBe(1);
      expect(viewport.added.get("scroll")).toBe(1);

      act(() => {
        viewport.setHeight(400);
        viewport.emit("resize");
      });
      for (const sheet of sheets) {
        expect(sheet.style.bottom).toBe("400px");
        expect(sheet.style.maxHeight).toBe("calc(100dvh - 400px)");
      }

      second.unmount();
      expect(viewport.listeners.get("resize")?.size).toBe(1);
      expect(viewport.removed.get("resize") ?? 0).toBe(0);

      act(() => {
        viewport.setHeight(300);
        viewport.emit("scroll");
      });
      expect(sheets[0]?.style.bottom).toBe("500px");

      first.unmount();
      expect(viewport.listeners.get("resize")?.size ?? 0).toBe(0);
      expect(viewport.listeners.get("scroll")?.size ?? 0).toBe(0);
      expect(viewport.removed.get("resize")).toBe(1);
      expect(viewport.removed.get("scroll")).toBe(1);
    } finally {
      cleanup();
      viewport.restore();
    }
  });

  test("keyboard inset notifies subscribers only when the inset changes", () => {
    const viewport = installViewport(800);
    let renders = 0;
    try {
      const view = renderDom(
        <InsetProbe
          onRender={() => {
            renders += 1;
          }}
        />,
      );
      expect(view.container.textContent).toBe("0");
      const settled = renders;
      act(() => {
        viewport.emit("resize");
        viewport.emit("scroll");
      });
      expect(renders).toBe(settled);

      act(() => {
        viewport.setHeight(400);
        viewport.emit("resize");
      });
      expect(view.container.textContent).toBe("400");
      expect(renders).toBeGreaterThan(settled);

      const updated = renders;
      act(() => {
        viewport.emit("scroll");
      });
      expect(renders).toBe(updated);
      view.unmount();
      expect(viewport.listeners.get("resize")?.size ?? 0).toBe(0);
      expect(viewport.removed.get("resize")).toBe(1);
      expect(viewport.removed.get("scroll")).toBe(1);
    } finally {
      cleanup();
      viewport.restore();
    }
  });

  test("open sheets share one reduced-motion listener and update together", () => {
    const first = renderDom(
      <MobileSheet open title="Motion first">
        <button type="button">First action</button>
      </MobileSheet>,
    );
    const second = renderDom(
      <MobileSheet open title="Motion second">
        <button type="button">Second action</button>
      </MobileSheet>,
    );
    try {
      const sheets = Array.from(
        document.querySelectorAll<HTMLElement>('[data-presentation="sheet"]'),
      );
      expect(sheets).toHaveLength(2);
      expect(mediaEvents.added).toBe(1);
      expect(sheets.every((sheet) => !Object.hasOwn(sheet.dataset, "reducedMotion"))).toBe(true);

      act(() => {
        reducedMotion.matches = true;
        for (const listener of mediaEvents.listeners) listener();
      });
      expect(sheets.every((sheet) => sheet.dataset.reducedMotion === "true")).toBe(true);

      second.unmount();
      expect(mediaEvents.removed).toBe(0);
      act(() => {
        reducedMotion.matches = false;
        for (const listener of mediaEvents.listeners) listener();
      });
      expect(sheets[0]?.dataset.reducedMotion).toBeUndefined();

      first.unmount();
      expect(mediaEvents.removed).toBe(1);
      expect(mediaEvents.listeners.size).toBe(0);
    } finally {
      cleanup();
    }
  });

  test("keyboard inset stays zero without a visualViewport", () => {
    const descriptor = Object.getOwnPropertyDescriptor(window, "visualViewport");
    Object.defineProperty(window, "visualViewport", {
      configurable: true,
      writable: true,
      value: undefined,
    });
    try {
      const view = renderDom(<InsetProbe />);
      expect(view.container.textContent).toBe("0");
      view.unmount();
    } finally {
      cleanup();
      if (descriptor === undefined) Reflect.deleteProperty(window, "visualViewport");
      else Object.defineProperty(window, "visualViewport", descriptor);
    }
  });
});

describe("overlay motion", () => {
  const stage = (height = 400): HTMLDivElement => {
    const node = document.createElement("div");
    document.body.append(node);
    stubSheetHeight(node, height);
    return node;
  };

  test("projects a flick onto the nearest detent", () => {
    expect(
      dragVelocity([
        { at: 0, y: 0 },
        { at: 16, y: 16 },
      ]),
    ).toBe(1);

    const projected = projectMomentum(40, 1);
    expect(projected).toBeCloseTo(539, 5);
    expect(nearestDetent(projected, [0, 100])).toBe(100);
    expect(nearestDetent(projectMomentum(40, 0), [0, 100])).toBe(0);
    expect(nearestDetent(40, [])).toBe(40);
  });

  test("exits from the live on-screen value on the damped spring", () => {
    const node = stage();
    node.style.transform = "translateY(48px)";
    const motion = createOverlayMotion(node, { reduced: false });

    expect(motion.current()).toBe(48);
    motion.exit(0.4);

    expect(motion.exiting).toBe(true);
    expect(node.style.transitionProperty).toBe("transform");
    expect(node.style.transitionTimingFunction).toBe("var(--spring-damped)");
    expect(translateY(node)).toBe(400);
    node.remove();
  });

  test("grabs an exit in flight and reverses from the value on screen", () => {
    const node = stage();
    const motion = createOverlayMotion(node, { reduced: false });

    motion.exit();
    node.style.transform = "translateY(260px)";
    motion.grab(260);

    expect(motion.exiting).toBe(false);
    expect(node.style.transitionProperty).toBe("none");
    expect(translateY(node)).toBe(260);

    motion.move(180);
    expect(translateY(node)).toBe(180);

    motion.settleTo(0, 0);
    expect(node.style.transitionProperty).toBe("transform");
    expect(node.style.transitionTimingFunction).toBe("var(--spring-damped)");
    expect(translateY(node)).toBe(0);
    node.remove();
  });

  test("keeps the reduced path to a cross-fade with no travel", () => {
    const node = stage();
    const motion = createOverlayMotion(node, { reduced: true });

    motion.exit();
    expect(node.style.transitionProperty).toBe("opacity");
    expect(node.style.transitionDuration).toBe("120ms");
    expect(node.style.opacity).toBe("0");
    expect(node.style.transform).toBe("");

    motion.settleTo(0, 0);
    expect(node.style.transitionProperty).toBe("none");
    expect(node.style.transform).toBe("");
    node.remove();
  });
});

let nowSpy: { mockRestore: () => void } | null = null;
const originalMatchMedia = Object.getOwnPropertyDescriptor(window, "matchMedia");

beforeEach(() => {
  reducedMotion.matches = false;
  document.body.style.overflow = "";
  dragClock.now = 1_000;
  mediaEvents.created = 0;
  mediaEvents.added = 0;
  mediaEvents.removed = 0;
  mediaEvents.listeners.clear();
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
  mediaEvents.listeners.clear();
  reducedMotion.matches = false;
  document.body.style.overflow = "";
  if (originalMatchMedia === undefined) Reflect.deleteProperty(window, "matchMedia");
  else Object.defineProperty(window, "matchMedia", originalMatchMedia);
  document.querySelectorAll("[data-mobile-scroll]").forEach((node) => {
    node.remove();
  });
});
