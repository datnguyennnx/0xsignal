/// <reference types="bun-types" />
import "../../../../test/setup";

import { afterAll, afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { act, fireEvent, within } from "@testing-library/react";
import { useEffect } from "react";

import type { PlaceOrderRequest } from "@/services/api";

import { stubModule } from "../../../../test/isolate";
import { cleanup, renderDom } from "../../../../test/render";

const SYMBOL = "BTC";
const MARK_PRICE = 100;
const PRECISION = { szDecimals: 2, maxLeverage: 50 };
const ROOT_FONT_SIZE_PX = 16;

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
const SPOT_DATA = {
  balances: [
    { coin: "USDC", total: "10000", hold: "0" },
    { coin: "HYPE", total: "5", hold: "0" },
  ],
};

const submitSpy = mock((_payload: PlaceOrderRequest) => {});
let stateOwners = 0;
let stateCalls = 0;
let walletMounts: string[] = [];

function CountingWalletMount({ mountKey }: { readonly mountKey: string }) {
  useEffect(() => {
    walletMounts.push(mountKey);
  }, [mountKey]);
  return null;
}

const userDataModule = await import("../hooks/use-user-data");
const metaModule = await import("../hooks/use-hyperliquid-meta");
const placeOrderModule = await import("../hooks/use-place-order");
const adjustLeverageMutationModule = await import("../hooks/use-adjust-leverage-mutation");
const marginModeMutationModule = await import("../hooks/use-margin-mode-mutation");
const effectiveAddressModule = await import("@/hooks/use-effective-address");
const walletLoaderModule = await import("@/components/connect-wallet-loader");

const userDataStub = stubModule(userDataModule, () => ({
  useClearinghouseState: () => ({ data: CH_DATA }),
  useSpotClearinghouseState: () => ({ data: SPOT_DATA }),
}));

const metaStub = stubModule(metaModule, () => ({
  useHyperliquidMeta: () => ({ getPrecision: () => PRECISION }),
}));

const placeOrderStub = stubModule(placeOrderModule, () => ({
  usePlaceOrder: () => ({ mutate: submitSpy, isPending: false }),
}));

const adjustLeverageMutationStub = stubModule(adjustLeverageMutationModule, () => ({
  useAdjustLeverageMutation: () => ({ isPending: false, confirm: () => {} }),
}));

const marginModeMutationStub = stubModule(marginModeMutationModule, () => ({
  useMarginModeMutation: () => ({ isPending: false, confirm: () => {} }),
}));

const effectiveAddressStub = stubModule(effectiveAddressModule, () => ({
  useIsSigningDisabled: () => false,
}));

const walletLoaderStub = stubModule(walletLoaderModule, () => ({
  ConnectWalletMount: CountingWalletMount,
}));

const TRADE_ORDER_FORM_KEY = walletLoaderModule.CONNECT_WALLET_KEYS.tradeOrderForm;

const orderFormStateModule = await import("./order-form-state");
const realUseOrderFormState = orderFormStateModule.useOrderFormState;

function useCountedOrderFormState(options: Parameters<typeof realUseOrderFormState>[0]) {
  const state = realUseOrderFormState(options);
  useEffect(() => {
    stateOwners += 1;
    return () => {
      stateOwners -= 1;
    };
  }, []);
  useEffect(() => {
    stateCalls += 1;
  });
  return state;
}

const orderFormStateStub = stubModule(orderFormStateModule, () => ({
  useOrderFormState: useCountedOrderFormState,
}));

const { OrderForm } = await import("./order-form");
const { OrderFormControllerProvider } =
  await import("@/features/trade/components/order-form-controller");
const { useOrderFormController } =
  await import("@/features/trade/components/order-form-controller-context");
const { OrderFormPanel } = await import("@/features/trade/components/order-form-panel");

type View = ReturnType<typeof renderDom>;

function probe(view: View): DOMStringMap {
  return view.getByTestId("controller-probe").dataset;
}

function inlinePanel(view: View): HTMLElement {
  return view.getByTestId("inline-panel");
}

function ControllerProbe() {
  const { side, orderType, size, price, reduceOnly, showTpSl, setSide } = useOrderFormController();
  return (
    <div>
      <div
        data-testid="controller-probe"
        data-side={side}
        data-order-type={orderType}
        data-size={size}
        data-price={price}
        data-reduce-only={String(reduceOnly)}
        data-show-tp-sl={String(showTpSl)}
      />
      <button type="button" onClick={() => setSide("buy")}>
        Set controller side buy
      </button>
      <button type="button" onClick={() => setSide("sell")}>
        Set controller side sell
      </button>
    </div>
  );
}

type HarnessProps = {
  readonly density?: "full" | "compact";
  readonly onAdvanced?: (() => void) | undefined;
};

function ProviderHarness({ density = "full", onAdvanced }: HarnessProps) {
  return (
    <OrderFormControllerProvider symbol={SYMBOL} assetIndex={0} markPrice={MARK_PRICE}>
      <div data-testid="inline-panel" data-density={density}>
        <OrderFormPanel density={density} {...(onAdvanced === undefined ? {} : { onAdvanced })} />
      </div>
      <ControllerProbe />
    </OrderFormControllerProvider>
  );
}

function DualDensityHarness() {
  return (
    <OrderFormControllerProvider symbol={SYMBOL} assetIndex={0} markPrice={MARK_PRICE}>
      <div data-testid="compact-panel">
        <OrderFormPanel density="compact" />
      </div>
      <div data-testid="full-panel">
        <OrderFormPanel density="full" />
      </div>
      <ControllerProbe />
    </OrderFormControllerProvider>
  );
}

function renderProvider(options: HarnessProps = {}): View {
  return renderDom(<ProviderHarness {...options} />);
}

const noop = (): void => {};

function createMediaQueryList(media: string): MediaQueryList {
  const bound = /(min|max)-width:\s*([\d.]+)rem/.exec(media);
  const widthRem = window.innerWidth / ROOT_FONT_SIZE_PX;
  const matches =
    !media.includes("prefers-reduced-motion") &&
    bound !== null &&
    (bound[1] === "min" ? widthRem >= Number(bound[2]) : widthRem <= Number(bound[2]));
  return Object.assign(
    { media, matches, onchange: null, dispatchEvent: () => false },
    { addEventListener: noop, removeEventListener: noop, addListener: noop, removeListener: noop },
  ) as unknown as MediaQueryList;
}

function setViewportWidth(widthRem: number): void {
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    writable: true,
    value: widthRem * ROOT_FONT_SIZE_PX,
  });
}

function resizeTo(widthRem: number): void {
  act(() => {
    setViewportWidth(widthRem);
    window.dispatchEvent(new window.Event("resize"));
  });
}

let restoreViewport = (): void => {};

beforeEach(() => {
  const innerWidth = Object.getOwnPropertyDescriptor(window, "innerWidth");
  const matchMedia = Object.getOwnPropertyDescriptor(window, "matchMedia");
  restoreViewport = () => {
    if (innerWidth === undefined) Reflect.deleteProperty(window, "innerWidth");
    else Object.defineProperty(window, "innerWidth", innerWidth);
    if (matchMedia === undefined) Reflect.deleteProperty(window, "matchMedia");
    else Object.defineProperty(window, "matchMedia", matchMedia);
  };

  setViewportWidth(30);
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string): MediaQueryList => createMediaQueryList(query),
  });

  stateOwners = 0;
  stateCalls = 0;
  walletMounts = [];
  submitSpy.mockClear();
});

afterEach(() => {
  cleanup();
  restoreViewport();
});

afterAll(() => {
  walletLoaderStub.restore();
  effectiveAddressStub.restore();
  marginModeMutationStub.restore();
  adjustLeverageMutationStub.restore();
  placeOrderStub.restore();
  metaStub.restore();
  userDataStub.restore();
  orderFormStateStub.restore();
});

describe("compact quick order density", () => {
  test("keeps the trade controls and hides the advanced risk fields", () => {
    const onAdvanced = mock(() => {});
    const view = renderProvider({ density: "compact", onAdvanced });
    const compact = within(inlinePanel(view));

    compact.getByRole("button", { name: /^Buy/ });
    compact.getByRole("button", { name: /^Sell/ });
    compact.getByRole("tab", { name: "Market" });
    compact.getByRole("combobox", { name: "Size asset" });
    compact.getByRole("slider");
    compact.getByRole("spinbutton", { name: "Size percentage" });
    compact.getByRole("button", { name: "Cross" });
    compact.getByRole("button", { name: "20x" });
    compact.getByRole("button", { name: "Place Order" });
    expect(compact.queryByLabelText("Price") === null).toBe(true);
    expect(compact.queryByRole("checkbox", { name: /Reduce Only/ }) === null).toBe(true);
    expect(compact.queryByRole("checkbox", { name: /Take Profit/ }) === null).toBe(true);

    fireEvent.click(compact.getByRole("tab", { name: "Limit" }));
    compact.getByLabelText("Price");
    fireEvent.click(compact.getByRole("button", { name: "Advanced" }));
    expect(onAdvanced).toHaveBeenCalledTimes(1);
  });

  test("shares state and the submit pipeline with the full panel under one controller", () => {
    const view = renderDom(<DualDensityHarness />);
    expect(stateOwners).toBe(1);
    expect(walletMounts.filter((key) => key === TRADE_ORDER_FORM_KEY)).toHaveLength(1);

    const compact = within(view.getByTestId("compact-panel"));
    const full = within(view.getByTestId("full-panel"));

    fireEvent.click(compact.getByRole("button", { name: /^Sell/ }));
    fireEvent.click(compact.getByRole("tab", { name: "Limit" }));
    fireEvent.change(compact.getByLabelText("Price"), { target: { value: "120" } });
    fireEvent.change(compact.getByLabelText(/^Size \(/), { target: { value: "240" } });

    expect(probe(view).side).toBe("sell");
    expect((full.getByLabelText("Price") as HTMLInputElement).value).toBe("120");
    expect((full.getByLabelText(/^Size \(/) as HTMLInputElement).value).toBe("240");

    fireEvent.click(compact.getByRole("button", { name: "Place Order" }));
    expect(submitSpy).toHaveBeenCalledTimes(1);

    submitSpy.mockClear();
    fireEvent.click(
      within(view.getByTestId("full-panel")).getByRole("button", { name: "Place Order" }),
    );
    expect(submitSpy).toHaveBeenCalledTimes(1);
    expect(submitSpy.mock.calls[0]?.[0]).toMatchObject({
      orders: [{ side: "sell", price: "120" }],
    });
  });
});

describe("desktop order form", () => {
  test("still renders standalone without a controller provider", () => {
    const view = renderDom(<OrderForm symbol={SYMBOL} assetIndex={0} markPrice={MARK_PRICE} />);
    const form = within(view.container);

    form.getByRole("button", { name: /^Buy/ });
    form.getByRole("tab", { name: "Market" });
    form.getByRole("tab", { name: "Limit" });
    form.getByRole("button", { name: "Place Order" });

    expect(view.container.querySelectorAll("fieldset").length).toBe(1);
    expect(view.getAllByRole("button", { name: "Place Order" }).length).toBe(1);
  });
});

describe("submit pipeline", () => {
  test("a single field change renders the shared form state once", () => {
    const view = renderProvider();
    const inline = within(inlinePanel(view));
    const before = stateCalls;

    fireEvent.change(inline.getByLabelText(/^Size \(/), { target: { value: "50" } });

    expect(stateCalls - before).toBe(1);
  });

  test("the inline CTA submits the controller state once per click", () => {
    const view = renderProvider();
    const inline = within(inlinePanel(view));

    fireEvent.click(inline.getByRole("button", { name: /^Sell/ }));
    fireEvent.click(inline.getByRole("tab", { name: "Limit" }));
    fireEvent.change(inline.getByLabelText("Price"), { target: { value: "120" } });
    fireEvent.change(inline.getByLabelText(/^Size \(/), { target: { value: "240" } });

    fireEvent.click(inline.getByRole("button", { name: "Place Order" }));
    expect(submitSpy).toHaveBeenCalledTimes(1);

    const first = submitSpy.mock.calls[0]?.[0] as PlaceOrderRequest;
    expect(first.orders).toHaveLength(1);
    expect(first.orders[0]).toMatchObject({
      symbol: SYMBOL,
      side: "sell",
      price: "120",
      orderType: { kind: "limit", timeInForce: "GTC" },
    });
    expect(first.orders[0]?.quantity).toBe("2.4");
  });
});

describe("risk editors", () => {
  test("open the responsive form presentation without resetting controller state", () => {
    const view = renderProvider();
    const inline = within(inlinePanel(view));

    fireEvent.click(inline.getByRole("button", { name: /^Sell/ }));
    fireEvent.change(inline.getByLabelText(/^Size \(/), { target: { value: "50" } });

    fireEvent.click(inline.getByRole("button", { name: "20x" }));
    const leverage = view.getByRole("dialog");
    expect(leverage.dataset.presentation).toBe("sheet");
    expect(leverage.textContent).toContain("Adjust Leverage");
    expect(within(leverage).queryByRole("button", { name: /^close$/i })).toBeNull();
    expect(leverage.querySelector('[data-slot="sheet-header-close"]')).toBeNull();
    fireEvent.keyDown(leverage, { key: "Escape" });
    expect(view.queryByRole("dialog") === null).toBe(true);
    expect(probe(view).side).toBe("sell");
    expect(probe(view).size).toBe("50");

    resizeTo(120);

    fireEvent.click(inline.getByRole("button", { name: "Cross" }));
    const margin = view.getByRole("dialog");
    expect(margin.dataset.presentation).toBe("dialog");
    expect(margin.textContent).toContain("Margin Mode");
    expect(within(margin).queryByRole("button", { name: /^close$/i })).toBeNull();
    expect(margin.querySelector('[aria-label="Close"]')).toBeNull();
    fireEvent.keyDown(margin, { key: "Escape" });
    expect(view.queryByRole("dialog") === null).toBe(true);
    expect(probe(view).side).toBe("sell");
    expect(probe(view).size).toBe("50");

    fireEvent.click(inline.getByRole("checkbox", { name: /Take Profit/ }));
    expect(probe(view).showTpSl).toBe("true");
    expect(probe(view).side).toBe("sell");
    expect(probe(view).size).toBe("50");
  });
});
