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
import { ResponsiveOverlay } from "@/components/overlays/responsive-overlay";
import type { OverlayRole } from "@/components/overlays/overlay-types";

import { cleanup, renderDom } from "../../test/render";

const ROOT_FONT_SIZE_PX = 16;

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

function renderSheet() {
  return renderDom(
    <MobileSheet open title="Sheet title" description="Sheet description" onOpenChange={() => {}}>
      <button type="button">First action</button>
      <button type="button">Second action</button>
    </MobileSheet>,
  );
}

function NestedSheetHarness() {
  const [parentOpen, setParentOpen] = useState(true);
  const [childOpen, setChildOpen] = useState(true);

  return (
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
  );
}

describe("MobileSheet", () => {
  test("defaults to the large detent with modal dialog semantics", () => {
    renderSheet();
    expect(sheetDialog("Sheet title").dataset.detent).toBe("large");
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

    fireEvent.keyDown(sheetDialog("Parent sheet"), { key: "Escape" });
    expect(document.body.style.overflow).toBe("scroll");
  });
});

describe("ActionSheet", () => {
  test("renders actions, gates disabled ones, and closes on selection or Cancel", () => {
    const onOpenChange = mock(() => {});
    const onEdit = mock(() => {});
    const onShare = mock(() => {});
    renderDom(
      <ActionSheet
        open
        onOpenChange={onOpenChange}
        title="Quick actions"
        actions={[
          { id: "edit", label: "Edit", onSelect: onEdit },
          { id: "delete", label: "Delete", onSelect: () => {}, destructive: true },
          { id: "share", label: "Share", onSelect: onShare, disabled: true },
        ]}
      />,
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
    <ResponsiveOverlay overlayRole={role} open onOpenChange={() => {}} title={title}>
      <button type="button">Primary action</button>
    </ResponsiveOverlay>,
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
