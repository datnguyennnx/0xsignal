/// <reference types="bun-types" />
import "../../../../test/setup";

import { afterAll, afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { within } from "@testing-library/react";
import { MemoryRouter } from "react-router";

import type { AsyncState } from "@/lib/async-state";
import type { AlertChannels, AlertDeliveries, ApiRule, ChannelRow } from "@/services/api/alerts";
import { useAuthStore } from "@/stores/use-auth-store";

import { cleanup, fireEvent, renderDom } from "../../../../test/render";
import { stubModule, type ModuleStubScope } from "../../../../test/isolate";

const modules = {
  formFactor: await import("@/lib/form-factor"),
  alerts: await import("@/features/alerts/hooks/use-alerts"),
  deliveries: await import("@/features/alerts/hooks/use-alert-deliveries"),
  deliveryPanel: await import("@/features/alerts/hooks/use-delivery-panel"),
  meta: await import("@/features/trade/hooks/use-hyperliquid-meta"),
  preview: await import("@/features/alerts/lib/preview"),
};

type FormFactor = "compact" | "medium" | "expanded";

const noop = (): void => undefined;
const testChannel = mock((_row: ChannelRow) => undefined);
const unlinkChannel = mock((_row: ChannelRow) => undefined);
const connectChannel = mock((_channel: string) => undefined);
const cancelLink = mock(() => undefined);

const btcAlert: ApiRule = {
  id: "rule-1",
  v: 1,
  kind: "price",
  name: "BTC breakout",
  for_seconds: 0,
  cooldown_seconds: 600,
  once: false,
  targets: ["inapp", "telegram"],
  severity: "warn",
  summary: "BTC crosses $100",
  enabled: true,
  condition: { subject: "price:BTC", op: "cross", value: 100 },
  createdAt: "2026-12-11T10:00:00.000Z",
};

const chAlert: ApiRule = {
  ...btcAlert,
  id: "rule-2",
  name: "Paused ETH alert",
  summary: "ETH falls below $2,000",
  enabled: false,
  targets: ["inapp"],
  condition: { subject: "price:ETH", op: "lte", value: 2000 },
};

const deliveries: AlertDeliveries = {
  deliveries: [
    {
      id: "delivery-1",
      ruleId: "rule-1",
      ruleName: "BTC breakout",
      severity: "warn",
      summary: "BTC crosses $100",
      firedAt: "2026-12-11T11:58:00.000Z",
      payload: {},
    },
  ],
  unread: 0,
};

const channelRow: ChannelRow = {
  id: "channel-1",
  channel: "telegram",
  destination: "@trader",
  label: "Trader",
  verifiedAt: "2026-12-11T10:00:00.000Z",
  lastError: "Chat not found",
  lastSentAt: "2026-12-11T11:58:00.000Z",
};

const channelsData: AlertChannels = {
  channels: [channelRow],
  available: { telegram: true },
};

function makePanel() {
  return {
    data: channelsData,
    isError: false,
    refetch: noop,
    state: { status: "ready", data: channelsData, stale: false } as AsyncState<AlertChannels>,
    activeCount: 2,
    pending: null,
    isTesting: () => false,
    isDeleting: () => false,
    connect: connectChannel,
    test: testChannel,
    unlink: unlinkChannel,
    cancel: cancelLink,
  };
}

let formFactor: FormFactor = "compact";
let alertsState: AsyncState<ApiRule[]> = { status: "ready", data: [btcAlert], stale: false };
let deliveriesState: AsyncState<AlertDeliveries> = {
  status: "ready",
  data: deliveries,
  stale: false,
};
let panel = makePanel();
let scopes: ModuleStubScope[] = [];

const installStubs = (): void => {
  scopes = [
    stubModule(modules.formFactor, () => ({ useFormFactor: () => formFactor })),
    stubModule(modules.alerts, () => ({
      useAlerts: () => ({ state: alertsState, refetch: noop }),
    })),
    stubModule(modules.deliveries, () => ({
      useAlertDeliveries: () => ({ state: deliveriesState }),
      useMarkDeliveriesSeen: () => ({ mutate: noop }),
    })),
    stubModule(modules.deliveryPanel, () => ({ useDeliveryPanel: () => panel })),
    stubModule(modules.meta, () => ({
      useHyperliquidMeta: () => ({
        getPrecision: () => ({ pxDecimals: 2, szDecimals: 2, maxLeverage: 50 }),
      }),
    })),
    stubModule(modules.preview, () => ({ usePricePreview: () => null })),
  ];
};

installStubs();
const { AlertsPage } = await import("@/pages/alerts");
const { MobileDeliveryPanel } = await import("./mobile-delivery-panel");

const originalFetch = globalThis.fetch;
let fetchCalls: string[] = [];

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderDom(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/alerts"]}>
        <AlertsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  formFactor = "compact";
  alertsState = { status: "ready", data: [btcAlert, chAlert], stale: false };
  deliveriesState = { status: "ready", data: deliveries, stale: false };
  panel = makePanel();
  fetchCalls = [];
  testChannel.mockClear();
  unlinkChannel.mockClear();
  connectChannel.mockClear();
  cancelLink.mockClear();
  useAuthStore.setState({
    token: "test-token",
    isAuthenticated: true,
    isLoading: false,
    user: null,
    hasLinkedWallet: false,
  });
  globalThis.fetch = Object.assign(
    (input: RequestInfo | URL) => {
      fetchCalls.push(input instanceof Request ? input.url : String(input));
      return Promise.reject(new Error("unexpected fetch"));
    },
    { preconnect: () => {} },
  ) as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  cleanup();
});

afterAll(() => {
  for (const scope of scopes.splice(0)) scope.restore();
});

describe("mobile alerts page", () => {
  test("paints touch cards for each rule with status, last fire, and actions", () => {
    const view = renderPage();

    expect(view.getByTestId("mobile-alerts-page")).not.toBeNull();
    expect(view.getByRole("heading", { level: 1, name: "Alerts" })).toBeDefined();

    const cards = view.baseElement.querySelectorAll<HTMLElement>("[data-mobile-alert]");
    expect(cards).toHaveLength(2);
    expect(cards[0]?.dataset.enabled).toBe("true");
    expect(cards[1]?.dataset.enabled).toBe("false");
    expect(cards[0]?.className).not.toContain("border-border");
    expect(cards[1]?.className).not.toContain("border-border");
    expect(view.getByText("Paused").className).not.toContain("border-border");

    const text = view.container.textContent ?? "";
    expect(text).toContain("BTC breakout");
    expect(text).toContain("BTC crosses $100");
    expect(text).toContain("crosses $100.00");
    expect(text).toContain("Active");
    expect(text).toContain("Paused");
    expect(text).toContain("Last fired");
    expect(text).toContain("In-app + Telegram");
    expect(view.getByText("Never")).toBeDefined();

    expect(view.getAllByRole("switch")).toHaveLength(2);
    expect(view.getByRole("switch", { name: "Enable alert BTC breakout" })).toBeDefined();
    expect(view.getByRole("button", { name: "Delete alert Paused ETH alert" })).toBeDefined();
  });

  test("loading paints three flat alert-card skeletons with dl rows and a live output", () => {
    alertsState = { status: "loading" };
    panel = { ...makePanel(), state: { status: "loading" } };

    const view = renderPage();
    const output = view.container.querySelector('output[aria-busy="true"]');
    expect(output?.textContent).toContain("Loading alerts");

    const cards = view.container.querySelectorAll<HTMLElement>("[data-mobile-alert-skeleton]");
    expect(cards).toHaveLength(3);
    for (const card of cards) {
      expect(card.getAttribute("aria-hidden")).toBe("true");
      expect(card.className).toContain("p-panel");
      expect(card.querySelectorAll("dl > div")).toHaveLength(4);
      expect(card.querySelector('[data-role="card"]')).toBeNull();
    }
    expect(view.container.querySelectorAll("[data-mobile-alert]").length).toBe(0);
  });

  test("opens the existing AlertSheet dialog from the compact header", () => {
    const view = renderPage();
    const newAlert = view.getByRole("button", { name: "New alert" });

    expect("mobileGlassButton" in newAlert.dataset).toBe(false);
    expect(newAlert.dataset.role).toBe("control");
    expect("material" in newAlert.dataset).toBe(false);
    expect(newAlert.dataset.semanticFill).toBe("");
    expect(newAlert.dataset.shape).toBe("capsule");
    expect(newAlert.className).toContain("hit-area");

    fireEvent.click(newAlert);

    const dialog = view.getByRole("dialog");
    expect(within(dialog).getByText("New alert")).toBeDefined();
    expect(within(dialog).getByRole("button", { name: "Arm alert" })).toBeDefined();
    expect(fetchCalls).toHaveLength(0);
  });

  test("keeps the sign-in gate before the mobile composition", () => {
    useAuthStore.setState({ token: null, isAuthenticated: false, isLoading: false });

    const view = renderPage();

    expect(view.getByText("Sign in to view your alerts")).toBeDefined();
    expect(view.getByRole("button", { name: "Sign In" })).toBeDefined();
    expect(view.queryByTestId("mobile-alerts-page")).toBeNull();
    expect(view.baseElement.querySelector("[data-mobile-alert]")).toBeNull();
    expect(fetchCalls.filter((url) => url.includes("/alerts"))).toHaveLength(0);
  });

  test("expanded keeps the desktop composition unchanged", () => {
    formFactor = "expanded";

    const view = renderPage();

    expect(view.queryByTestId("mobile-alerts-page")).toBeNull();
    expect(view.baseElement.querySelector("[data-mobile-alert]")).toBeNull();
    expect(view.getByText("Rules that fire when their condition matches.")).toBeDefined();
    expect(view.getByText("Where alerts are sent.")).toBeDefined();
    expect(view.getAllByRole("switch")).toHaveLength(2);
    expect(fetchCalls).toHaveLength(0);
  });
});

describe("mobile delivery panel", () => {
  test("shows channel status, last delivery, and keeps test, retry, and unlink", () => {
    const view = renderDom(<MobileDeliveryPanel />);
    const card = within(view.getByTestId("mobile-delivery-panel"));

    expect(card.getByText("Telegram")).toBeDefined();
    expect(card.getByText("Connected")).toBeDefined();
    expect(card.getByText("Trader")).toBeDefined();
    expect(card.getByText(/Last sent/)).toBeDefined();
    expect(card.getByText("Chat not found")).toBeDefined();
    expect(card.getByText("In-app")).toBeDefined();

    fireEvent.click(card.getByRole("button", { name: "Test" }));
    expect(testChannel).toHaveBeenCalledWith(channelRow);

    fireEvent.click(card.getByRole("button", { name: "Retry" }));
    expect(testChannel).toHaveBeenCalledTimes(2);

    fireEvent.click(card.getByRole("button", { name: "Unlink" }));
    const dialog = view.getByRole("dialog");
    expect(within(dialog).getByText("Unlink Telegram?")).toBeDefined();
    fireEvent.click(within(dialog).getByRole("button", { name: "Unlink" }));

    expect(unlinkChannel).toHaveBeenCalledWith(channelRow);
    expect(fetchCalls).toHaveLength(0);
  });

  test("loading renders two card shells and a live output", () => {
    panel = { ...makePanel(), state: { status: "loading" } };

    const view = renderDom(<MobileDeliveryPanel />);
    expect(view.container.querySelector('output[aria-busy="true"]')?.textContent).toContain(
      "Loading delivery channels",
    );
    const cards = view.container.querySelectorAll<HTMLElement>('[data-role="card"]');
    expect(cards).toHaveLength(2);
    expect(cards[0]?.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(0);
    expect(cards[0]?.querySelector("button")).toBeNull();
  });

  test("offers connect while disconnected and preserves loading and error states", () => {
    panel = {
      ...makePanel(),
      data: { channels: [], available: { telegram: true } },
      state: { status: "empty", reason: "first-use" },
      activeCount: 1,
    };

    const view = renderDom(<MobileDeliveryPanel />);
    const card = within(view.getByTestId("mobile-delivery-panel"));

    expect(card.getAllByText("Not connected").length).toBeGreaterThan(0);
    fireEvent.click(card.getByRole("button", { name: "Connect" }));
    expect(connectChannel).toHaveBeenCalledWith("telegram");
  });
});
