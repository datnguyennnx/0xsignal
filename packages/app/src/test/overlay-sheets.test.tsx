/// <reference types="bun-types" />
/*
 * HUMAN-CHECK: drag arbitration (handle vs. scroll) and virtual-keyboard/dvh behavior are
 * device-level interactions; this contract covers the accessible lifecycle instead.
 */
import "../../test/setup";
import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { act, fireEvent, within } from "@testing-library/react";
import { useState } from "react";

import { ActionSheet } from "@/components/overlays/action-sheet";
import { MobileSheet } from "@/components/ui/sheet";
import { OverlayProvider } from "@/components/overlays/overlay-provider";
import { ResponsiveDialog } from "@/components/overlays/responsive-dialog";
import { ResponsiveOverlay } from "@/components/overlays/responsive-overlay";
import { SheetHeader } from "@/components/overlays/sheet-header";
import type { OverlayRole } from "@/components/overlays/overlay-types";

import { cleanup, renderDom } from "../../test/render";

const ROOT_FONT_SIZE_PX = 16;
const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const reducedMotion = { matches: false };

function mediaMatches(query: string): boolean {
  if (query.includes("prefers-reduced-motion")) {
    return query.includes("reduce") ? reducedMotion.matches : !reducedMotion.matches;
  }
  const widthPx = window.innerWidth;
  for (const match of query.matchAll(/(min|max)-width:\s*([\d.]+)(rem|px)?/g)) {
    const amount = Number(match[2] ?? "0");
    const boundPx = match[3] === "rem" ? amount * ROOT_FONT_SIZE_PX : amount;
    if (match[1] === "min" && widthPx < boundPx) return false;
    if (match[1] === "max" && widthPx > boundPx) return false;
  }
  return query.includes("width");
}

function createMediaQueryList(media: string): MediaQueryList {
  return {
    media,
    matches: mediaMatches(media),
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  } as unknown as MediaQueryList;
}

let restoreWindowGlobals: () => void = () => {};

function setViewportWidth(widthRem: number): void {
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    writable: true,
    value: widthRem * ROOT_FONT_SIZE_PX,
  });
}

function resizeViewport(widthRem: number): void {
  act(() => {
    setViewportWidth(widthRem);
    window.dispatchEvent(new window.Event("resize"));
  });
}

const body = () => within(document.body);

function presentationRoot(presentation: string): HTMLElement {
  const root = document.querySelector<HTMLElement>(`[data-presentation="${presentation}"]`);
  if (root === null) throw new Error(`missing [data-presentation="${presentation}"]`);
  return root;
}

function dialogRoot(name: string): HTMLElement {
  const dialog = body().getByRole("dialog", { name });
  expect(dialog.getAttribute("aria-modal")).toBe("true");
  return dialog;
}

function sheetDialog(name: string): HTMLElement {
  const dialog = dialogRoot(name);
  expect(dialog.dataset.presentation).toBe("sheet");
  return dialog;
}

function closeButton(root: HTMLElement): HTMLElement {
  const button = within(root).queryAllByRole("button", { name: "Close" })[0];
  if (button === undefined) throw new Error("no button named Close in the overlay");
  return button;
}

function backdrop(): HTMLElement {
  const selector = '[data-overlay-backdrop], [data-slot="dialog-overlay"], [data-backdrop]';
  const candidates = document.querySelectorAll<HTMLElement>(selector);
  const element = candidates.item(candidates.length - 1);
  if (element === null) throw new Error("the sheet exposes no clickable backdrop");
  return element;
}

const focusableElements = (root: HTMLElement): HTMLElement[] =>
  Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));

function hasSafeAreaInset(root: HTMLElement): boolean {
  return [root, ...root.querySelectorAll<HTMLElement>("*")].some((element) => {
    const classes = element.getAttribute("class") ?? "";
    const style = element.getAttribute("style") ?? "";
    return `${classes} ${style}`.includes("safe-area-inset-bottom");
  });
}

interface SheetHarnessProps {
  readonly detent?: "compact" | "medium" | "large" | "full";
  readonly dismissible?: boolean;
  readonly initiallyOpen?: boolean;
  readonly onOpenChange?: (open: boolean) => void;
}

function SheetHarness({
  detent,
  dismissible,
  initiallyOpen = true,
  onOpenChange,
}: SheetHarnessProps) {
  const [open, setOpen] = useState(initiallyOpen);

  return (
    <OverlayProvider>
      <button type="button" onClick={() => setOpen(true)}>
        Open sheet
      </button>
      <MobileSheet
        open={open}
        title="Sheet title"
        description="Sheet description"
        onOpenChange={(next) => {
          setOpen(next);
          onOpenChange?.(next);
        }}
        {...(detent === undefined ? {} : { detent })}
        {...(dismissible === undefined ? {} : { dismissible })}
      >
        <button type="button">First action</button>
        <button type="button">Second action</button>
      </MobileSheet>
    </OverlayProvider>
  );
}

function NestedSheetHarness() {
  const [parentOpen, setParentOpen] = useState(true);
  const [childOpen, setChildOpen] = useState(true);

  return (
    <OverlayProvider>
      <MobileSheet
        open={parentOpen}
        title="Parent sheet"
        description="Parent description"
        onOpenChange={setParentOpen}
      >
        <button type="button">Parent action</button>
        <MobileSheet
          open={childOpen}
          title="Child sheet"
          description="Child description"
          onOpenChange={setChildOpen}
        >
          <button type="button">Child action</button>
        </MobileSheet>
      </MobileSheet>
    </OverlayProvider>
  );
}

describe("MobileSheet", () => {
  test("renders dialog semantics, drag handle, safe area, detent and close control", () => {
    const view = renderDom(<SheetHarness />);

    const sheet = sheetDialog("Sheet title");
    expect(sheet.dataset.detent).toBe("large");
    expect(sheet.querySelector("[data-sheet-drag-handle]")).not.toBeNull();
    expect(hasSafeAreaInset(sheet)).toBe(true);
    expect(body().getByText("Sheet description")).toBeDefined();
    expect(closeButton(sheet)).toBeDefined();

    view.unmount();
    renderDom(<SheetHarness detent="full" />);
    expect(sheetDialog("Sheet title").dataset.detent).toBe("full");
  });

  test("dismissal follows the dismissible flag", () => {
    const onOpenChange = mock(() => {});
    const sheetView = renderDom(<SheetHarness onOpenChange={onOpenChange} />);

    fireEvent.keyDown(sheetDialog("Sheet title"), { key: "Escape" });
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(body().queryByRole("dialog", { name: "Sheet title" })).toBeNull();

    fireEvent.click(body().getByRole("button", { name: "Open sheet" }));
    fireEvent.click(backdrop());
    expect(onOpenChange).toHaveBeenCalledTimes(2);
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    sheetView.unmount();

    const locked = mock(() => {});
    renderDom(<SheetHarness dismissible={false} onOpenChange={locked} />);
    fireEvent.keyDown(sheetDialog("Sheet title"), { key: "Escape" });
    fireEvent.click(backdrop());
    expect(locked).not.toHaveBeenCalled();

    fireEvent.click(closeButton(sheetDialog("Sheet title")));
    expect(locked).toHaveBeenCalledWith(false);
  });

  test("moves focus inside, traps Tab, locks scroll and restores both on close", () => {
    document.body.style.overflow = "scroll";
    renderDom(<SheetHarness initiallyOpen={false} />);
    const opener = body().getByRole("button", { name: "Open sheet" });
    opener.focus();
    fireEvent.click(opener);

    const sheet = sheetDialog("Sheet title");
    expect(sheet.contains(document.activeElement)).toBe(true);
    expect(document.body.style.overflow).toBe("hidden");

    const focusables = focusableElements(sheet);
    expect(focusables.length).toBeGreaterThanOrEqual(2);
    const first = focusables[0]!;
    const last = focusables.at(-1)!;
    last.focus();
    fireEvent.keyDown(last, { key: "Tab" });
    expect(document.activeElement).toBe(first);
    first.focus();
    fireEvent.keyDown(first, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(last);

    fireEvent.click(closeButton(sheet));
    expect(body().queryByRole("dialog", { name: "Sheet title" })).toBeNull();
    expect(document.activeElement).toBe(opener);
    expect(document.body.style.overflow).toBe("scroll");
  });

  test("marks reduced motion on the sheet root only when the preference matches", () => {
    reducedMotion.matches = true;
    const reduced = renderDom(<SheetHarness />);
    expect(sheetDialog("Sheet title").dataset.reducedMotion).toBe("true");
    reduced.unmount();

    reducedMotion.matches = false;
    renderDom(<SheetHarness />);
    expect(Object.hasOwn(sheetDialog("Sheet title").dataset, "reducedMotion")).toBe(false);
  });

  test("nested sheets close top-first and hold one scroll lock", () => {
    document.body.style.overflow = "scroll";
    renderDom(<NestedSheetHarness />);
    expect(document.body.style.overflow).toBe("hidden");

    const childAction = within(sheetDialog("Child sheet")).getByRole("button", {
      name: "Child action",
    });
    childAction.focus();
    fireEvent.keyDown(childAction, { key: "Escape" });

    const remaining = Array.from(
      document.querySelectorAll<HTMLElement>('[data-presentation="sheet"]'),
    );
    expect(remaining).toHaveLength(1);
    expect(remaining[0]?.textContent).toContain("Parent description");
    expect(document.body.style.overflow).toBe("hidden");

    fireEvent.click(closeButton(sheetDialog("Parent sheet")));
    expect(document.body.style.overflow).toBe("scroll");
  });

  test("SheetHeader renders title, description and a Close control inside a sheet", () => {
    const onOpenChange = mock(() => {});
    renderDom(
      <OverlayProvider>
        <MobileSheet open onOpenChange={onOpenChange}>
          <SheetHeader title="Header title" description="Header description" />
        </MobileSheet>
      </OverlayProvider>,
    );

    const sheet = presentationRoot("sheet");
    expect(within(sheet).getByText("Header title")).toBeDefined();
    expect(within(sheet).getByText("Header description")).toBeDefined();
    fireEvent.click(closeButton(sheet));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

describe("ActionSheet", () => {
  test("renders actions, gates disabled ones, and closes on selection or Cancel", () => {
    const onOpenChange = mock(() => {});
    const onEdit = mock(() => {});
    const onShare = mock(() => {});
    renderDom(
      <OverlayProvider>
        <ActionSheet
          open
          onOpenChange={onOpenChange}
          title="Quick actions"
          actions={[
            { id: "edit", label: "Edit", onSelect: onEdit },
            { id: "delete", label: "Delete", onSelect: () => {}, destructive: true },
            { id: "share", label: "Share", onSelect: onShare, disabled: true },
          ]}
        />
      </OverlayProvider>,
    );

    expect(presentationRoot("action-sheet")).toBeDefined();
    expect(body().getByRole("button", { name: "Delete" }).dataset.destructive).toBe("true");

    const disabled = body().getByRole("button", { name: "Share" });
    const disabledFlag =
      (disabled as HTMLButtonElement).disabled || disabled.getAttribute("aria-disabled") === "true";
    expect(disabledFlag).toBe(true);
    fireEvent.click(disabled);
    expect(onShare).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();

    fireEvent.click(body().getByRole("button", { name: "Edit" }));
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);

    fireEvent.click(body().getByRole("button", { name: "Cancel" }));
    expect(onOpenChange).toHaveBeenCalledTimes(2);
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });
});

function renderResponsiveOverlay(role: OverlayRole, title: string): void {
  renderDom(
    <OverlayProvider>
      <ResponsiveOverlay overlayRole={role} open onOpenChange={() => {}} title={title}>
        <button type="button">Primary action</button>
      </ResponsiveOverlay>
    </OverlayProvider>,
  );
}

describe("ResponsiveOverlay", () => {
  test("form at compact width is a medium sheet", () => {
    setViewportWidth(30);
    renderResponsiveOverlay("form", "Profile form");

    expect(sheetDialog("Profile form").dataset.detent).toBe("medium");
    expect(document.querySelector('[data-presentation="dialog"]')).toBeNull();
  });

  test("search-picker at compact width is a full-height sheet", () => {
    setViewportWidth(30);
    renderResponsiveOverlay("search-picker", "Search picker");

    expect(sheetDialog("Search picker").dataset.detent).toBe("full");
  });

  test("form at expanded width is a dialog and follows a resize back to compact", () => {
    setViewportWidth(70);
    renderResponsiveOverlay("form", "Profile form");

    expect(document.querySelector('[data-presentation="sheet"]')).toBeNull();
    const marker = presentationRoot("dialog");
    const dialog = dialogRoot("Profile form");
    expect(marker.contains(dialog) || dialog.contains(marker)).toBe(true);

    resizeViewport(30);
    expect(document.querySelector('[data-presentation="dialog"]')).toBeNull();
    sheetDialog("Profile form");
  });
});

function renderResponsiveDialog(title: string): void {
  renderDom(
    <OverlayProvider>
      <ResponsiveDialog open onOpenChange={() => {}} title={title}>
        <button type="button">Save</button>
      </ResponsiveDialog>
    </OverlayProvider>,
  );
}

describe("ResponsiveDialog", () => {
  test("renders a dialog at expanded width and a sheet at compact width", () => {
    setViewportWidth(70);
    renderResponsiveDialog("Account settings");

    expect(document.querySelector('[data-presentation="sheet"]')).toBeNull();
    const marker = presentationRoot("dialog");
    const dialog = dialogRoot("Account settings");
    expect(marker.contains(dialog) || dialog.contains(marker)).toBe(true);

    resizeViewport(30);
    expect(document.querySelector('[data-presentation="dialog"]')).toBeNull();
    sheetDialog("Account settings");
  });
});

beforeEach(() => {
  const innerWidthDescriptor = Object.getOwnPropertyDescriptor(window, "innerWidth");
  const matchMediaDescriptor = Object.getOwnPropertyDescriptor(window, "matchMedia");

  restoreWindowGlobals = () => {
    if (innerWidthDescriptor === undefined) Reflect.deleteProperty(window, "innerWidth");
    else Object.defineProperty(window, "innerWidth", innerWidthDescriptor);
    if (matchMediaDescriptor === undefined) Reflect.deleteProperty(window, "matchMedia");
    else Object.defineProperty(window, "matchMedia", matchMediaDescriptor);
  };

  reducedMotion.matches = false;
  document.body.style.overflow = "";
  setViewportWidth(30);
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string): MediaQueryList => createMediaQueryList(query),
  });
});

afterEach(() => {
  cleanup();
  restoreWindowGlobals();
  reducedMotion.matches = false;
  document.body.style.overflow = "";
});
