/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const readSource = (path: string): string => readFileSync(new URL(path, import.meta.url), "utf8");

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

    expect(options).not.toContain("@web3icons/react");
    expect(status).not.toContain("@web3icons/react");
    expect(options).toContain("@/components/icons/brands");
    expect(status).toContain("@/components/icons/brands");
    expect(options).not.toContain("useLightRef");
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
