/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const SOURCE = readFileSync(
  new URL("../features/asset-detail/mobile/mobile-asset-detail.tsx", import.meta.url),
  "utf8",
);

const ORDERBOOK_DETAIL_SOURCE = readFileSync(
  new URL("../features/trade/mobile/mobile-orderbook-detail.tsx", import.meta.url),
  "utf8",
);

const WALLET_IMPORT =
  /import\s*\{[^}]*\bWalletProvider\b[^}]*\}\s*from\s*["']@\/components\/wallet-provider["']/;

function hasWalletBoundary(source: string): boolean {
  const walletOpen = source.indexOf("<WalletProvider>");
  const controllerOpen = source.indexOf("<OrderFormControllerProvider");
  const controllerClose = source.indexOf("</OrderFormControllerProvider>");
  const walletClose = source.indexOf("</WalletProvider>");
  return (
    WALLET_IMPORT.test(source) &&
    walletOpen !== -1 &&
    walletOpen < controllerOpen &&
    controllerOpen < controllerClose &&
    controllerClose < walletClose
  );
}

describe("mobile wallet boundary", () => {
  test("mounts the page order controller inside the real wallet provider", () => {
    expect(hasWalletBoundary(SOURCE)).toBe(true);

    const controllerOpen = SOURCE.indexOf("<OrderFormControllerProvider");
    const controllerClose = SOURCE.indexOf("</OrderFormControllerProvider>");
    expect(SOURCE.slice(controllerOpen, controllerClose)).toContain("{shell}");

    const shellOpen = SOURCE.indexOf("const shell = (");
    const shellClose = SOURCE.indexOf("return (", shellOpen);
    const shellTree = SOURCE.slice(shellOpen, shellClose);
    expect(shellTree).toContain("<MobileTradeScrollBody");
    expect(shellTree).toContain("<MobilePushedView");
    expect(SOURCE).toContain("<MobileQuickOrder");
    expect(SOURCE).toContain("<MobileAccountSections");
    expect(SOURCE).toContain("<MobileAccountDetail");

    expect(SOURCE).not.toContain("WalletRoot");
  });

  test("hosts the inline sections on the root and the detail on a pushed page", () => {
    expect(SOURCE).toMatch(
      /import\s*\{[^}]*\bMobileAccountSections\b[^}]*\}\s*from\s*["'][^"']*mobile-positions-panel["']/,
    );
    expect(SOURCE).toMatch(
      /import\s*\{[^}]*\bMobileAccountDetail\b[^}]*\}\s*from\s*["']@\/features\/trade\/mobile\/mobile-account-detail["']/,
    );

    const rootOpen = SOURCE.indexOf("<MobileAccountSections");
    const pushedOpen = SOURCE.indexOf("data-mobile-scroll-pushed");
    const detailOpen = SOURCE.indexOf("<MobileAccountDetail");
    expect(rootOpen).toBeGreaterThan(-1);
    expect(pushedOpen).toBeGreaterThan(rootOpen);
    expect(detailOpen).toBeGreaterThan(pushedOpen);
    expect(SOURCE).not.toContain("MobileAccountChips");
    expect(SOURCE).not.toContain("<MobilePositionsPanel");
  });

  test("exposes the flat trade screen, split, pushed layer and chart order entry", () => {
    expect(SOURCE).toMatch(/data-testid=["']mobile-trade-screen["']/);
    expect(SOURCE).toMatch(/data-mode=/);
    expect(SOURCE).toMatch(/data-trade-split=/);
    expect(SOURCE).toMatch(/data-testid=["']mobile-quick-order["']/);
    expect(SOURCE).toMatch(/data-mobile-scroll-pushed/);
    expect(SOURCE).not.toMatch(/chart-focus-quick-bar/);
    expect(SOURCE).toMatch(/<MobileOrderbookDetail[^>]*layout="symmetric"/);
    expect(ORDERBOOK_DETAIL_SOURCE).toMatch(/layout === "symmetric" \? controller : null/);
    expect(ORDERBOOK_DETAIL_SOURCE).toMatch(/<OrderEntrySheet/);
    expect(SOURCE).toMatch(/data-view=\{view\}/);
  });
});
