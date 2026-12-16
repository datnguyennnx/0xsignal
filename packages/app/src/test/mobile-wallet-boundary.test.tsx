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

const readSource = (path: string): string => readFileSync(new URL(path, import.meta.url), "utf8");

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

    expect(SOURCE).toContain("<MobileAccountSections {...props} />");
    expect(SOURCE).toContain("<MobileAccountDetail {...props} />");
    const rootOpen = SOURCE.indexOf("<AccountSections");
    const pushedOpen = SOURCE.indexOf("data-mobile-scroll-pushed");
    const detailOpen = SOURCE.indexOf("<AccountDetail");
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
    expect(SOURCE).toContain("<MobileOrderbookDetail {...props} />");
    expect(SOURCE).toMatch(/<OrderbookDetail[^>]*layout="symmetric"/);
    expect(ORDERBOOK_DETAIL_SOURCE).toMatch(/layout === "symmetric" \? controller : null/);
    expect(ORDERBOOK_DETAIL_SOURCE).toMatch(/<OrderEntrySheet/);
    expect(SOURCE).toMatch(/data-view=\{view\}/);
  });
});

describe("connect wallet flow shell", () => {
  test("loads the panel chunk lazily behind a visible skeleton fallback", () => {
    const dialog = readSource("../components/connect-wallet-dialog.tsx");
    const loader = readSource("../components/connect-wallet-loader.ts");
    const loading = readSource("../components/connect-wallet-loading.tsx");
    const provider = readSource("../components/wallet-provider.tsx");
    const runtime = readSource("../components/wallet-runtime.ts");

    expect(dialog).not.toMatch(/from\s+["']@\/components\/connect-wallet-panels["']/);
    expect(dialog).toContain('import("@/components/connect-wallet-panels")');
    expect(dialog).toContain("ConnectWalletPanelsSkeleton");
    expect(loader).toContain("ConnectWalletLoadingShell");
    expect(loader).not.toContain("fallback: null");
    expect(loader).toContain("loadConnectPanels");
    expect(loader).toContain("requestWalletRuntime");
    expect(loader).toContain("scheduleIdlePrewarm");
    expect(provider).toContain("scheduleIdlePrewarm");
    expect(provider).toContain("useConnect()");
    expect(provider).toContain("useSignMessage()");
    expect(runtime).toContain("IDLE_DELAY_MS = 1200");
    expect(loading).toContain('aria-busy="true"');
  });

  test("trade route hooks use the wallet context instead of wagmi", () => {
    const hookSources = [
      "../features/trade/hooks/use-place-order.ts",
      "../features/trade/hooks/use-cancel-orders-mutation.ts",
      "../features/trade/hooks/use-margin-mode-mutation.ts",
      "../features/trade/hooks/use-adjust-leverage-mutation.ts",
    ].map((path) => readSource(path));

    for (const source of hookSources) {
      expect(source).not.toMatch(/from\s+["']wagmi["']/);
      expect(source).toContain("useWalletConnection()");
    }
  });

  test("uses local brand icons without web3icons or per-row light observers", () => {
    const options = readSource("../components/wallet-connect-options.tsx");
    const status = readSource("../components/connect-wallet-status.tsx");
    const utilities = readSource("../styles/utilities.css");

    expect(options).not.toContain("@web3icons/react");
    expect(status).not.toContain("@web3icons/react");
    expect(options).toContain("@/components/icons/brands");
    expect(status).toContain("@/components/icons/brands");
    expect(options).not.toContain("useLightRef");
    expect(options).not.toContain("connect-option-enter");
    expect(options).not.toContain("state-enter");
    expect(utilities).not.toContain("connect-option-enter");
  });

  test("mounts the wallet link retry only while a link is pending", () => {
    const login = readSource("../components/login-providers.tsx");
    const panels = readSource("../components/connect-wallet-panels.tsx");
    const signInPanel = login.slice(
      login.indexOf("export function useSignInPanel"),
      login.indexOf("export function WalletLinkRetryMount"),
    );

    expect(signInPanel).not.toContain("useWalletLinkRetry()");
    expect(login).toContain("export function WalletLinkRetryMount()");
    expect(panels).toContain("pendingAddress !== null && <WalletLinkRetryMount />");
  });

  test("warms the connect flow on contact for every owned connect action", () => {
    const orderFormPanel = readSource("../features/trade/components/order-form-panel.tsx");
    const positionManagement = readSource("../features/trade/components/position-management.tsx");
    const alertsManager = readSource("../features/alerts/components/alerts-manager.tsx");
    const portfolioView = readSource("../features/portfolio/components/portfolio-view.tsx");
    const userNav = readSource("../components/user-nav.tsx");

    for (const source of [orderFormPanel, positionManagement, alertsManager, portfolioView]) {
      expect(source).toContain("onPointerDown={warmConnectDialog}");
      expect(source).toContain("onTouchStart={warmConnectDialog}");
    }
    expect(userNav).toContain("warmConnectDialog");
    expect(userNav).toContain("onPointerDown={onWarm}");
    expect(userNav).toContain("onTouchStart={onWarm}");
    expect(userNav).toContain("onPointerDown={item.onWarm}");
    expect(userNav).toContain("onTouchStart={item.onWarm}");
  });
});
