/// <reference types="bun-types" />
import "../../../test/setup";
import { afterEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

import {
  isTopSheetLayer,
  lockScroll,
  registerSheetLayer,
  SHEET_IDS,
  type SheetId,
} from "./sheet-contract";

const SHEET_SOURCE = readFileSync(new URL("../ui/sheet.tsx", import.meta.url), "utf8");
const PROVIDER_SOURCE = readFileSync(new URL("./overlay-provider.tsx", import.meta.url), "utf8");
const MENU_SOURCE = readFileSync(
  new URL("../../layouts/mobile/mobile-menu-sheet.tsx", import.meta.url),
  "utf8",
);

const CONTRACT_IDS = [
  "menu",
  "nav",
  "margin-mode",
  "leverage",
  "risk",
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

  test("every surface routes scroll locking and dismissal through the contract", () => {
    expect(SHEET_SOURCE).toContain("@/components/overlays/sheet-contract");
    expect(PROVIDER_SOURCE).toContain('from "./sheet-contract"');
    expect(MENU_SOURCE).toContain("@/components/overlays/sheet-contract");
    expect(SHEET_SOURCE).not.toMatch(/scrollLockCount|bodyLockCount|bodyOverflowBeforeLock/);
    expect(PROVIDER_SOURCE).not.toMatch(/document\.body\.style\.overflow/);
    expect(MENU_SOURCE).not.toContain("lockScrollOwners");
    expect(MENU_SOURCE).not.toContain("EXIT_MS");
    expect(MENU_SOURCE).not.toContain("document.addEventListener");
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
