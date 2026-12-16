/// <reference types="bun-types" />
import "../../test/setup";

import { afterAll, afterEach, beforeEach, describe, expect, test } from "bun:test";
import { act, fireEvent, waitFor } from "@testing-library/react";
import { createElement } from "react";

import * as connectWalletLoader from "@/components/connect-wallet-loader";
import type { AuthUser } from "@/lib/auth-session";
import { refreshTokenPath } from "@/lib/route-registry";
import { useAuthStore } from "@/stores/use-auth-store";

import { jsonResponse, stubFetch } from "./fixtures";
import { cleanup, renderDom } from "../../test/render";
import { stubModule } from "../../test/isolate";

const { CONNECT_WALLET_KEYS, ConnectWalletMount } = connectWalletLoader;

const CH_DATA = {
  marginSummary: {
    accountValue: "10000",
    totalNtlPos: "0",
    totalRawUsd: "10000",
    totalMarginUsed: "0",
  },
  withdrawable: "10000",
  assetPositions: [],
};
const SPOT_DATA = { balances: [{ coin: "USDC", total: "10000", hold: "0" }] };
const ada: AuthUser = { userId: "user-1", provider: "google", avatarUrl: null, displayName: "Ada" };
const OWN = "0x0000000000000000000000000000000000000001";

let ownAddress: string | undefined;

const originalFetch = globalThis.fetch;
const requests = stubFetch((url: string) => {
  if (
    url.includes(refreshTokenPath()) ||
    url.includes("/api/ticker") ||
    url.includes("/api/markets")
  ) {
    return jsonResponse({ error: "Unauthorized" }, 401);
  }
  return jsonResponse({});
});

const realUserData = await import("@/features/trade/hooks/use-user-data");
const realMeta = await import("@/features/trade/hooks/use-hyperliquid-meta");
const realPlaceOrder = await import("@/features/trade/hooks/use-place-order");
const realAdjustLeverage = await import("@/features/trade/hooks/use-adjust-leverage-mutation");
const realMarginMode = await import("@/features/trade/hooks/use-margin-mode-mutation");
const realEffectiveAddress = await import("@/hooks/use-effective-address");
const realOrderFormFields = await import("@/features/trade/components/order-form-fields");

const userData = stubModule(realUserData, () => ({
  useClearinghouseState: () => ({ data: CH_DATA }),
  useSpotClearinghouseState: () => ({ data: SPOT_DATA }),
}));

const meta = stubModule(realMeta, () => ({
  useHyperliquidMeta: () => ({ getPrecision: () => ({ szDecimals: 2, maxLeverage: 50 }) }),
}));

const placeOrder = stubModule(realPlaceOrder, () => ({
  usePlaceOrder: () => ({ mutate: () => undefined, isPending: false }),
}));

const adjustLeverage = stubModule(realAdjustLeverage, () => ({
  useAdjustLeverageMutation: () => ({ isPending: false, confirm: () => undefined }),
}));

const marginMode = stubModule(realMarginMode, () => ({
  useMarginModeMutation: () => ({ isPending: false, confirm: () => undefined }),
}));

const effectiveAddress = stubModule(realEffectiveAddress, () => ({
  useOwnAddress: () => ownAddress,
  useWhaleAddress: () => undefined,
  useIsSigningDisabled: () => ownAddress === undefined,
}));

const orderFormFields = stubModule(realOrderFormFields, () => ({
  OrderFormFields: () => createElement("div", { "data-testid": "order-fields" }),
}));

const { OrderFormControllerProvider } =
  await import("@/features/trade/components/order-form-controller");
const { OrderFormPanel } = await import("@/features/trade/components/order-form-panel");

afterAll(() => {
  userData.restore();
  meta.restore();
  placeOrder.restore();
  adjustLeverage.restore();
  marginMode.restore();
  effectiveAddress.restore();
  orderFormFields.restore();
  globalThis.fetch = originalFetch;
});

afterEach(cleanup);

function resetAuth(): void {
  useAuthStore.setState({
    token: null,
    isAuthenticated: false,
    isLoading: false,
    user: null,
    hasLinkedWallet: false,
  });
}

async function bootFromUnauthorizedRefresh(): Promise<void> {
  useAuthStore.setState({
    token: "stale-token",
    isAuthenticated: true,
    isLoading: true,
    user: null,
    hasLinkedWallet: false,
  });
  const cancel = useAuthStore.getState().initialize();
  await waitFor(() => {
    expect(useAuthStore.getState().isLoading).toBe(false);
  });
  cancel();
}

function renderOrderForm() {
  return renderDom(
    createElement(
      OrderFormControllerProvider,
      { symbol: "BTC", assetIndex: 0, markPrice: 100 },
      createElement(OrderFormPanel, { density: "compact" }),
    ),
  );
}

function refreshCalls(): number {
  return requests.filter((request) => request.url.endsWith(refreshTokenPath())).length;
}

describe("public trade auth boundary", () => {
  beforeEach(() => {
    ownAddress = undefined;
    requests.length = 0;
    resetAuth();
  });

  test("a refresh 401 boots anonymous and the order action asks for a wallet", async () => {
    await bootFromUnauthorizedRefresh();

    expect(useAuthStore.getState().token).toBeNull();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);

    const view = renderOrderForm();

    expect(view.getByText("Connect a wallet to trade")).toBeDefined();
    expect(view.getByRole("button", { name: "Connect Wallet" })).toBeDefined();
    expect(view.queryByRole("button", { name: "Sign In" })).toBeNull();
    expect(refreshCalls()).toBe(1);
  });

  test("a connected wallet without a session is asked to sign in", async () => {
    await bootFromUnauthorizedRefresh();
    ownAddress = OWN;

    const view = renderOrderForm();

    expect(view.getByText("Sign in to trade")).toBeDefined();
    expect(view.getByRole("button", { name: "Sign In" })).toBeDefined();
    expect(view.queryByRole("button", { name: "Connect Wallet" })).toBeNull();

    act(() => {
      useAuthStore.setState({
        token: "live-token",
        isAuthenticated: true,
        user: ada,
        hasLinkedWallet: true,
      });
    });

    await waitFor(() => {
      expect(view.queryByText("Sign in to trade")).toBeNull();
    });
  });

  test("the order-form connect CTA warms the flow on pointerdown and touchstart", () => {
    resetAuth();
    ownAddress = undefined;
    let warmCalls = 0;
    const warmStub = stubModule(connectWalletLoader, () => ({
      warmConnectDialog: () => {
        warmCalls += 1;
      },
    }));
    try {
      const view = renderOrderForm();
      const button = view.getByRole("button", { name: "Connect Wallet" });

      fireEvent.pointerDown(button);
      fireEvent.touchStart(button);

      expect(warmCalls).toBe(2);
    } finally {
      warmStub.restore();
    }
  });
});

describe("connect wallet mount claims", () => {
  test("duplicate and remounted claims stay idempotent", () => {
    const view = renderDom(
      createElement(
        "div",
        null,
        createElement(ConnectWalletMount, { mountKey: CONNECT_WALLET_KEYS.tradeOrderForm }),
        createElement(ConnectWalletMount, { mountKey: CONNECT_WALLET_KEYS.tradeOrderForm }),
      ),
    );
    expect(view.container.textContent).toBe("");
    view.unmount();

    const remount = renderDom(
      createElement(ConnectWalletMount, { mountKey: CONNECT_WALLET_KEYS.tradeOrderForm }),
    );
    remount.unmount();
  });
});
