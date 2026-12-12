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
});
