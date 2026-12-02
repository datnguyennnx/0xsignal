/// <reference types="bun-types" />
import "../../../../test/setup";
import { afterAll, afterEach, describe, expect, mock, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement } from "react";
import { MemoryRouter } from "react-router";

import { stubFetch } from "../../../test/fixtures";

const OWN = "0x0000000000000000000000000000000000000001";
const realFetch = globalThis.fetch;
const noop = (): void => undefined;

let ownAddress: string | undefined;

mock.module("@/hooks/use-effective-address", () => ({
  useOwnAddress: () => ownAddress,
  useWhaleAddress: () => undefined,
  useIsSigningDisabled: () => false,
}));

mock.module("./position-management-panels", () => ({
  PositionManagementPanels: () => createElement("div", { "data-testid": "position-panels" }),
  PositionTabTriggers: () => createElement("span", null, "tabs"),
}));

mock.module("./position-management-modals", () => ({
  PositionManagementModals: () => null,
}));

mock.module("../hooks/use-position-management-data", () => ({
  usePositionManagementData: () => ({
    readOnly: false,
    signingDisabled: false,
    positions: [],
    isChLoading: false,
    isChError: false,
    retryPositions: noop,
    tabCounts: { balances: 0, positions: 0, openOrders: 0 },
  }),
}));

mock.module("../hooks/use-position-actions", () => ({
  usePositionActions: () => ({
    handleCancelOrder: noop,
    handleCancelAllConfirm: () => false,
    handleCloseMarket: noop,
    submitCloseLimit: noop,
    isCancelPending: false,
    isPlacePending: false,
  }),
}));

mock.module("../hooks/use-position-modals-state", () => ({
  usePositionModalsState: () => ({
    closeLimitPosition: null,
    setCloseLimitPosition: noop,
    tpSlModalOrder: null,
    setTpSlModalOrder: noop,
    cancelAllDialogOpen: false,
    setCancelAllDialogOpen: noop,
    handleCloseLimitConfirm: noop,
    handleCancelAllConfirm: () => false,
  }),
}));

const { PositionManagement } = await import("./position-management");
const { useAuthStore } = await import("@/stores/use-auth-store");
const { cleanup, renderDom } = await import("../../../../test/render");

function renderPositionManagement() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderDom(
    createElement(
      QueryClientProvider,
      { client },
      createElement(MemoryRouter, null, createElement(PositionManagement, {})),
    ),
  );
}

afterEach(() => {
  ownAddress = undefined;
  globalThis.fetch = realFetch;
  useAuthStore.setState({ token: null, isAuthenticated: false });
  cleanup();
});
afterAll(() => {
  mock.restore();
});

describe("PositionManagement with an anonymous wallet", () => {
  test("asks for sign-in without mounting the connected shell", () => {
    ownAddress = OWN;
    useAuthStore.setState({ token: null, isAuthenticated: false });
    const calls = stubFetch({});

    const view = renderPositionManagement();

    const text = view.container.textContent ?? "";
    expect(text).toContain("Sign in to view your positions");
    expect(view.container.querySelector('[data-slot="tabs"]')).toBeNull();
    expect(view.container.querySelector('[data-testid="position-panels"]')).toBeNull();
    expect(calls.filter((call) => call.url.includes("/api/user"))).toHaveLength(0);
  });
});

describe("PositionManagement with a signed-in wallet", () => {
  test("keeps the connected tab shell", () => {
    ownAddress = OWN;
    useAuthStore.setState({ token: "test-token", isAuthenticated: true });

    const view = renderPositionManagement();

    const text = view.container.textContent ?? "";
    expect(text).not.toContain("Sign in to view your positions");
    expect(view.container.querySelector('[data-slot="tabs"]')).not.toBeNull();
    expect(view.container.querySelector('[data-testid="position-panels"]')).not.toBeNull();
  });
});
