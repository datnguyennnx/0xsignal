/// <reference types="bun-types" />
import "../../../test/setup";
import { afterEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

import { getIsSheetSnapshot, subscribeIsSheet } from "../side-panel-sheet-store";
import {
  focusableElements,
  isTopSheetLayer,
  lockScroll,
  registerSheetLayer,
  SHEET_IDS,
  trapTabFocus,
  type SheetId,
} from "./sheet-contract";

const SIDE_PANEL_SOURCE = readFileSync(new URL("../side-panel.tsx", import.meta.url), "utf8");

const CONTRACT_IDS = [
  "menu",
  "nav",
  "margin-mode",
  "leverage",
  "risk",
  "picker-confirm",
  "settings-choice",
  "settings-confirm",
  "wallet-connect",
  "alert",
  "close-limit",
  "cancel-all",
  "delivery-unlink",
  "coin",
  "calendar-filter",
  "orderbook-row",
  "entry",
] as const satisfies readonly SheetId[];

afterEach(() => {
  document.body.style.overflow = "";
  document.querySelectorAll("[data-mobile-scroll]").forEach((node) => node.remove());
});

describe("sheet contract", () => {
  test("exposes one unique id list that covers every real sheet", () => {
    for (const id of CONTRACT_IDS) expect(SHEET_IDS).toContain(id);
    expect(new Set(SHEET_IDS).size).toBe(SHEET_IDS.length);
    expect(SHEET_IDS).not.toContain("settings-picker");
    expect(SHEET_IDS).not.toContain("picker");
    expect(SHEET_IDS).not.toContain("picker-search");
  });

  test("ref-counts owner and body locks independently", () => {
    document.body.style.overflow = "scroll";
    const owner = document.createElement("div");
    owner.dataset.mobileScroll = "";
    owner.style.overflow = "auto";
    document.body.append(owner);

    const releaseOwner = lockScroll();
    const releaseBody = lockScroll({ body: true });

    expect(owner.style.overflow).toBe("hidden");
    expect(document.body.style.overflow).toBe("hidden");

    releaseBody();
    expect(document.body.style.overflow).toBe("scroll");
    expect(owner.style.overflow).toBe("hidden");

    releaseOwner();
    expect(owner.style.overflow).toBe("auto");
  });

  test("a body lock captured over a foreign hidden owner never restores hidden", () => {
    document.body.style.overflow = "hidden";
    const releaseSheet = lockScroll({ body: true });
    document.body.style.overflow = "";
    releaseSheet();
    expect(document.body.style.overflow).toBe("");
  });

  test("leaves a foreign body overflow change alone when releasing", () => {
    document.body.style.overflow = "scroll";
    const release = lockScroll({ body: true });
    document.body.style.overflow = "clip";
    release();
    expect(document.body.style.overflow).toBe("clip");
  });

  test("nested body leases restore the original value once", () => {
    document.body.style.overflow = "clip";
    const releaseOuter = lockScroll({ body: true });
    const releaseInner = lockScroll({ body: true });
    expect(document.body.style.overflow).toBe("hidden");
    releaseInner();
    expect(document.body.style.overflow).toBe("hidden");
    releaseOuter();
    expect(document.body.style.overflow).toBe("clip");
  });

  test("restores an owner only when the lock still owns its overflow", () => {
    const owner = document.createElement("div");
    owner.dataset.mobileScroll = "";
    owner.style.overflow = "auto";
    document.body.append(owner);
    const release = lockScroll();
    expect(owner.style.overflow).toBe("hidden");
    owner.style.overflow = "scroll";
    release();
    expect(owner.style.overflow).toBe("scroll");
    owner.remove();
  });

  test("snapshots owners matched by a later nested lease", () => {
    const first = document.createElement("div");
    first.dataset.mobileScroll = "";
    first.style.overflow = "auto";
    document.body.append(first);
    const releaseFirst = lockScroll();
    expect(first.style.overflow).toBe("hidden");

    const second = document.createElement("div");
    second.dataset.mobileScrollPushed = "";
    second.style.overflow = "scroll";
    document.body.append(second);
    const releaseSecond = lockScroll();
    expect(second.style.overflow).toBe("hidden");

    releaseSecond();
    expect(first.style.overflow).toBe("hidden");
    expect(second.style.overflow).toBe("hidden");

    releaseFirst();
    expect(first.style.overflow).toBe("auto");
    expect(second.style.overflow).toBe("scroll");
    first.remove();
    second.remove();
  });

  test("only the last registered layer is dismissible", () => {
    const first = document.createElement("div");
    const second = document.createElement("div");
    const releaseFirst = registerSheetLayer(first);
    const releaseSecond = registerSheetLayer(second);

    expect(isTopSheetLayer(first)).toBe(false);
    expect(isTopSheetLayer(second)).toBe(true);

    releaseSecond();
    expect(isTopSheetLayer(first)).toBe(true);

    releaseFirst();
    expect(isTopSheetLayer(first)).toBe(false);
  });

  test("the side panel shares the contract focus selector and trap", () => {
    expect(SIDE_PANEL_SOURCE).toContain("@/components/overlays/sheet-contract");
    expect(SIDE_PANEL_SOURCE).not.toContain("FOCUSABLE_SELECTOR =");
    expect(SIDE_PANEL_SOURCE).not.toContain("prefers-reduced-motion");
  });

  test("shared focus helpers select and cycle the contract's focusables", () => {
    const root = document.createElement("div");
    root.innerHTML =
      '<button type="button">First</button><input type="text" /><button type="button" disabled>Disabled</button>';
    document.body.append(root);
    try {
      const focusables = focusableElements(root);
      expect(focusables).toHaveLength(2);
      const first = focusables[0]!;
      const last = focusables[1]!;

      last.focus();
      let forwardPrevented = false;
      trapTabFocus(root, {
        shiftKey: false,
        preventDefault: () => {
          forwardPrevented = true;
        },
      } as unknown as KeyboardEvent);
      expect(forwardPrevented).toBe(true);
      expect(document.activeElement).toBe(first);

      first.focus();
      let backwardPrevented = false;
      trapTabFocus(root, {
        shiftKey: true,
        preventDefault: () => {
          backwardPrevented = true;
        },
      } as unknown as KeyboardEvent);
      expect(backwardPrevented).toBe(true);
      expect(document.activeElement).toBe(last);
    } finally {
      root.remove();
    }
  });

  test("trapTabFocus cycles a caller-supplied cached focusable list", () => {
    const root = document.createElement("div");
    const first = document.createElement("button");
    const last = document.createElement("button");
    root.append(first, last);
    document.body.append(root);
    try {
      last.focus();
      let prevented = false;
      trapTabFocus(
        root,
        {
          shiftKey: false,
          preventDefault: () => {
            prevented = true;
          },
        } as unknown as KeyboardEvent,
        [first, last],
      );
      expect(prevented).toBe(true);
      expect(document.activeElement).toBe(first);
    } finally {
      root.remove();
    }
  });

  test("cached side-panel sheet snapshot notifies only when width changes class", () => {
    const widthDescriptor = Object.getOwnPropertyDescriptor(window, "innerWidth");
    const setWidth = (width: number): void => {
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        writable: true,
        value: width,
      });
    };
    const restore = (): void => {
      if (widthDescriptor === undefined) Reflect.deleteProperty(window, "innerWidth");
      else Object.defineProperty(window, "innerWidth", widthDescriptor);
    };
    let notifications = 0;
    const unsubscribe = subscribeIsSheet(() => {
      notifications += 1;
    });
    try {
      setWidth(390);
      window.dispatchEvent(new window.Event("resize"));
      expect(getIsSheetSnapshot()).toBe(true);
      const settled = notifications;

      window.dispatchEvent(new window.Event("resize"));
      expect(notifications).toBe(settled);

      setWidth(1280);
      window.dispatchEvent(new window.Event("resize"));
      expect(getIsSheetSnapshot()).toBe(false);
      expect(notifications).toBe(settled + 1);
    } finally {
      unsubscribe();
      restore();
    }
  });

  const flushHistory = async (): Promise<void> => {
    await Promise.resolve();
    await Promise.resolve();
  };

  const overlayToken = (): number | null => {
    const state = window.history.state as Record<string, unknown> | null;
    const token = state?.["__0xsignalSheetLayer"];
    return typeof token === "number" ? token : null;
  };

  test("opening pushes one entry per layer and back closes them top-first", async () => {
    const route = window.location.href;
    const parent = document.createElement("div");
    const child = document.createElement("div");
    const closed: string[] = [];
    const releaseParent = registerSheetLayer(parent, 0, () => {
      closed.push("parent");
      return true;
    });
    const parentToken = overlayToken();
    const releaseChild = registerSheetLayer(child, 1, () => {
      closed.push("child");
      return true;
    });
    const childToken = overlayToken();

    expect(parentToken).not.toBeNull();
    expect(childToken).not.toBeNull();
    expect(childToken).not.toBe(parentToken);

    window.history.back();

    expect(closed).toEqual(["child"]);
    expect(overlayToken()).toBe(parentToken);
    expect(window.location.href).toBe(route);

    releaseChild();
    expect(isTopSheetLayer(parent)).toBe(true);
    releaseParent();
    await flushHistory();
    expect(overlayToken()).not.toBe(parentToken);
  });

  test("a programmatic release pops exactly its own entry", async () => {
    const node = document.createElement("div");
    const release = registerSheetLayer(node, 0, () => true);
    const token = overlayToken();

    expect(token).not.toBeNull();

    release();
    await flushHistory();

    expect(overlayToken()).not.toBe(token);
  });

  test("a detached and reattached node reuses its entry instead of pushing twice", async () => {
    const node = document.createElement("div");
    const first = registerSheetLayer(node, 0, () => true);
    const token = overlayToken();
    first();
    const second = registerSheetLayer(node, 0, () => true);

    expect(overlayToken()).toBe(token);

    await flushHistory();
    expect(overlayToken()).toBe(token);

    second();
    await flushHistory();
    expect(overlayToken()).not.toBe(token);
  });

  test("a reopen before the close reconciles keeps the new entry live", async () => {
    const firstNode = document.createElement("div");
    const firstRelease = registerSheetLayer(firstNode, 0, () => true);
    const firstToken = overlayToken();
    firstRelease();

    const secondNode = document.createElement("div");
    const secondRelease = registerSheetLayer(secondNode, 0, () => true);
    const secondToken = overlayToken();

    expect(secondToken).not.toBe(firstToken);

    await flushHistory();
    expect(overlayToken()).toBe(secondToken);

    secondRelease();
    await flushHistory();
    expect(overlayToken()).not.toBe(secondToken);
  });

  test("a route pushed over a sheet survives that sheet's release", async () => {
    const before = window.location.href;
    const node = document.createElement("div");
    const release = registerSheetLayer(node, 0, () => true);
    expect(overlayToken()).not.toBeNull();

    window.history.pushState({ key: "nav-entry" }, "", "/trade/ETH");
    const navigated = window.location.pathname;
    expect(navigated).toBe("/trade/ETH");

    release();
    await flushHistory();

    expect(window.location.pathname).toBe(navigated);
    const state = window.history.state as Record<string, unknown> | null;
    expect(state?.["key"]).toBe("nav-entry");
    expect(state?.["__0xsignalSheetLayer"]).toBeUndefined();

    const plain = document.createElement("div");
    const releasePlain = registerSheetLayer(plain, 0, () => true);
    const plainToken = overlayToken();
    expect(plainToken).not.toBeNull();

    releasePlain();
    await flushHistory();

    expect(overlayToken()).not.toBe(plainToken);
    expect(window.location.pathname).toBe(navigated);

    window.history.replaceState(null, "", before);
  });
});
