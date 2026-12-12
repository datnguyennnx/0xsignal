/// <reference types="bun-types" />
import "../../../../test/setup";

import { afterAll, afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { fireEvent, within } from "@testing-library/react";
import { useEffect } from "react";

import type { PlaceOrderRequest } from "@/services/api";
import { useAuthStore } from "@/stores/use-auth-store";

import { stubModule } from "../../../../test/isolate";
import { cleanup, renderDom } from "../../../../test/render";

const SYMBOL = "BTC";
const MARK_PRICE = 100;
const PRECISION = { szDecimals: 2, maxLeverage: 50 };
const OWN = "0x0000000000000000000000000000000000000001";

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

type Side = "buy" | "sell";

const submitSpy = mock((_payload: PlaceOrderRequest) => {});
let walletMounts: string[] = [];
let ownAddress: string | undefined = OWN;
let openedWallet: string[] = [];

function CountingWalletMount({ mountKey }: { mountKey: string }) {
  useEffect(() => {
    walletMounts.push(mountKey);
  }, [mountKey]);
  return null;
}

const { MobileQuickOrder } = await import("@/features/trade/mobile/mobile-quick-order");

const userDataModule = await import("@/features/trade/hooks/use-user-data");
const metaModule = await import("@/features/trade/hooks/use-hyperliquid-meta");
const placeOrderModule = await import("@/features/trade/hooks/use-place-order");
const adjustLeverageMutationModule =
  await import("@/features/trade/hooks/use-adjust-leverage-mutation");
const marginModeMutationModule = await import("@/features/trade/hooks/use-margin-mode-mutation");
const effectiveAddressModule = await import("@/hooks/use-effective-address");
const walletLoaderModule = await import("@/components/connect-wallet-loader");

const userDataStub = stubModule(userDataModule, () => ({
  useClearinghouseState: () => ({ data: CH_DATA }),
  useSpotClearinghouseState: () => ({ data: SPOT_DATA }),
}));

const metaStub = stubModule(metaModule, () => ({
  useHyperliquidMeta: () => ({ getPrecision: () => PRECISION, getAssetIndex: () => 0 }),
}));

const placeOrderStub = stubModule(placeOrderModule, () => ({
  usePlaceOrder: () => ({ mutate: submitSpy, isPending: false }),
}));

const adjustLeverageMutationStub = stubModule(adjustLeverageMutationModule, () => ({
  useAdjustLeverageMutation: (options: {
    leverage: number;
    onConfirm?: (leverage: number) => void;
    onOpenChange: (open: boolean) => void;
  }) => ({
    isPending: false,
    confirm: () => {
      options.onConfirm?.(options.leverage);
      options.onOpenChange(false);
    },
  }),
}));

const marginModeMutationStub = stubModule(marginModeMutationModule, () => ({
  useMarginModeMutation: (options: {
    mode: "cross" | "isolated";
    onConfirm?: (mode: "cross" | "isolated") => void;
    onOpenChange: (open: boolean) => void;
  }) => ({
    isPending: false,
    confirm: () => {
      options.onConfirm?.(options.mode);
      options.onOpenChange(false);
    },
  }),
}));

const effectiveAddressStub = stubModule(effectiveAddressModule, () => ({
  useOwnAddress: () => ownAddress,
  useWhaleAddress: () => undefined,
  useIsSigningDisabled: () => false,
}));

const walletLoaderStub = stubModule(walletLoaderModule, () => ({
  ConnectWalletMount: CountingWalletMount,
  openConnectWallet: (key: string) => {
    openedWallet.push(key);
  },
}));

const TRADE_ORDER_FORM_KEY = walletLoaderModule.CONNECT_WALLET_KEYS.tradeOrderForm;

const { OrderFormControllerProvider, useOrderFormController } =
  await import("@/features/trade/components/order-form-controller");

function ControllerProbe() {
  const { side, orderType, size, price, reduceOnly, showTpSl } = useOrderFormController();
  return (
    <div
      data-testid="controller-probe"
      data-side={side}
      data-order-type={orderType}
      data-size={size}
      data-price={price}
      data-reduce-only={String(reduceOnly)}
      data-show-tp-sl={String(showTpSl)}
    />
  );
}

function Harness() {
  return (
    <OrderFormControllerProvider symbol={SYMBOL} assetIndex={0} markPrice={MARK_PRICE}>
      <MobileQuickOrder />
      <ControllerProbe />
    </OrderFormControllerProvider>
  );
}

type View = ReturnType<typeof renderDom>;

const renderQuick = (): View => renderDom(<Harness />);

const quickRoot = (view: View): HTMLElement => view.getByTestId("mobile-quick-order");

const quick = (view: View) => within(quickRoot(view));

const probe = (view: View): DOMStringMap => view.getByTestId("controller-probe").dataset;

const sideGroup = (container: HTMLElement): HTMLElement =>
  within(container).getByRole("group", { name: "Order side" });

const sideButton = (container: HTMLElement, side: Side): HTMLElement =>
  within(sideGroup(container)).getByRole("button", { name: side === "buy" ? "Buy" : "Sell" });

const pressed = (container: HTMLElement, side: Side): boolean =>
  sideButton(container, side).getAttribute("aria-pressed") === "true";

beforeEach(() => {
  walletMounts = [];
  ownAddress = OWN;
  openedWallet = [];
  submitSpy.mockClear();
  useAuthStore.setState({ token: "test-token", isAuthenticated: true });
});

afterEach(() => {
  cleanup();
  document.querySelector("#overlay-root")?.replaceChildren();
  useAuthStore.setState({ token: null, isAuthenticated: false });
});

afterAll(() => {
  walletLoaderStub.restore();
  effectiveAddressStub.restore();
  marginModeMutationStub.restore();
  adjustLeverageMutationStub.restore();
  placeOrderStub.restore();
  metaStub.restore();
  userDataStub.restore();
});

describe("mobile quick order", () => {
  test("renders the flat compact form with one order type control and no tablist", () => {
    const view = renderQuick();
    const panel = quick(view);
    const root = quickRoot(view);

    expect(root.dataset.side).toBe("buy");
    expect(pressed(root, "buy")).toBe(true);
    expect(pressed(root, "sell")).toBe(false);
    expect(panel.queryByRole("tab") === null).toBe(true);
    expect(panel.queryByRole("tablist") === null).toBe(true);
    expect(panel.getAllByRole("combobox", { name: "Order type" })).toHaveLength(1);
    expect(panel.queryAllByRole("button", { name: /^(Market|Limit)$/ })).toHaveLength(0);

    const typeSelect = panel.getByRole("combobox", { name: "Order type" }) as HTMLSelectElement;
    expect(typeSelect.value).toBe("market");
    expect(typeSelect.className).toContain("h-[40px]");
    expect(typeSelect.className).toContain("text-[14px]");
    expect(typeSelect.parentElement?.parentElement?.className).toContain("min-h-(--hit-min)");
    expect(typeSelect.className).not.toContain("[--hit-min:44px]");
    const typeWrapper = typeSelect.closest<HTMLElement>('[data-slot="native-select-wrapper"]')!;
    expect(typeWrapper.className).toContain("w-full");
    expect(typeWrapper.className).toContain("min-w-0");
    expect(typeWrapper.className).toContain("max-w-none");

    const price = panel.getByLabelText("Price") as HTMLInputElement;
    expect(price.disabled).toBe(true);
    expect(price.placeholder).toBe("Market price");
    expect(price.className).toContain("w-full");
    expect(price.className).toContain("min-w-0");
    expect(price.className).toContain("h-[36px]");
    expect(price.className).toContain("text-[14px]");
    expect(price.closest("div")?.className).toContain("min-h-(--hit-min)");
    expect(price.className).not.toContain("[--hit-min:44px]");

    const fields = root.querySelectorAll<HTMLElement>("fieldset")[1]!;
    expect(fields.className).toContain("flex-col");
    expect(fields.className).toContain("w-full");
    expect(fields.className).toContain("min-w-0");
    expect(fields.className).toContain("gap-2");
    expect(sideGroup(root).parentElement).toBe(fields);
    expect(fields.contains(typeWrapper)).toBe(true);
    expect(fields.contains(price)).toBe(true);

    panel.getByRole("combobox", { name: "Size asset" });
    expect(panel.getByRole("spinbutton", { name: /^Size \(/ })).toBeDefined();
    expect(panel.queryByRole("spinbutton", { name: "Size percentage" }) === null).toBe(true);

    const slider = panel.getByRole("slider") as HTMLInputElement;
    expect(slider.min).toBe("0");
    expect(slider.max).toBe("100");
    expect(slider.step).toBe("25");

    panel.getByText("Available");
    panel.getByText("Est. fee");
    panel.getByText("Order value");
    panel.getByText("Margin required");
    const settings = panel.getByRole("group", { name: "Order settings" });
    expect(within(settings).getAllByRole("button")).toHaveLength(2);
    const modeChip = within(settings).getByRole("button", { name: "Margin mode Cross" });
    const leverageChip = within(settings).getByRole("button", { name: "Leverage 20x" });
    expect(modeChip.className).toContain("h-[36px]");
    expect(modeChip.className).toContain("text-[12px]");
    expect(modeChip.className).toContain("hit-area");
    expect(modeChip.className).not.toContain("[--hit-min:44px]");
    expect(leverageChip.className).toContain("h-[36px]");
    expect(panel.queryByRole("button", { name: /^Risk/ }) === null).toBe(true);
    expect(panel.queryByRole("button", { name: "Advanced" }) === null).toBe(true);

    const side = sideGroup(root);
    expect(side.className).toContain("p-[1px]");
    const buyButton = within(side).getByRole("button", { name: "Buy" });
    expect(buyButton.className).toContain("h-[32px]");
    expect(buyButton.className).toContain("text-[12px]");
    expect(buyButton.className).toContain("hit-area");
    expect(buyButton.className).not.toContain("[--hit-min:44px]");

    const sizeInput = panel.getByRole("spinbutton", { name: /^Size \(/ });
    expect(sizeInput.className).toContain("h-[36px]");
    expect(sizeInput.className).toContain("text-[17px]");
    expect(sizeInput.closest("div")?.className).toContain("min-h-(--hit-min)");
    expect(sizeInput.className).not.toContain("[--hit-min:44px]");
    const unitSelect = panel.getByRole("combobox", { name: "Size asset" }) as HTMLSelectElement;
    expect(unitSelect.className).toContain("h-[36px]");
    expect(unitSelect.className).toContain("text-[12px]");
    expect(unitSelect.closest("label")?.className).toContain("min-h-(--hit-min)");
    expect(unitSelect.className).not.toContain("[--hit-min:44px]");

    const reduceRow = panel.getByRole("checkbox", { name: /Reduce Only/ }).closest("label")!;
    expect(reduceRow.className).toContain("min-h-[40px]");
    expect(reduceRow.className).toContain("hit-area");
    expect(reduceRow.className).not.toContain("[--hit-min:44px]");
    expect(reduceRow.className).toContain("[&>[aria-hidden]]:size-[20px]");

    const cta = panel.getByRole("button", { name: "Buy BTC" });
    expect(cta.className).toContain("h-[48px]");
    expect(cta.className).toContain("text-[14px]");

    panel.getByRole("checkbox", { name: /Take Profit/ });
    expect(panel.queryByLabelText("Take profit price") === null).toBe(true);
    expect(panel.queryByLabelText("Stop loss price") === null).toBe(true);

    fireEvent.change(typeSelect, { target: { value: "limit" } });
    expect(probe(view).orderType).toBe("limit");
    const limitPrice = panel.getByLabelText("Price") as HTMLInputElement;
    expect(limitPrice.disabled).toBe(false);
    expect(limitPrice.placeholder).toBe("0.00");
  });

  test("opens margin mode and leverage as two separate compact sheets", () => {
    const view = renderQuick();
    const panel = quick(view);

    fireEvent.click(panel.getByRole("button", { name: "Margin mode Cross" }));

    const modeSheet = view.getByRole("dialog");
    expect(modeSheet.dataset.presentation).toBe("sheet");
    expect(modeSheet.dataset.sheet).toBe("margin-mode");
    const mode = within(modeSheet);

    mode.getByRole("heading", { name: "Margin mode" });
    mode.getByRole("button", { name: "Use cross margin" });
    mode.getByRole("button", { name: "Use isolated margin" });
    mode.getByText("Margin limited to this position.");
    expect(mode.queryByRole("combobox", { name: "Order type" }) === null).toBe(true);
    expect(mode.queryByRole("button", { name: "Back to advanced" }) === null).toBe(true);

    fireEvent.click(mode.getByRole("button", { name: "Close" }));
    expect(view.queryByRole("dialog") === null).toBe(true);

    fireEvent.click(panel.getByRole("button", { name: "Leverage 20x" }));

    const leverageSheet = view.getByRole("dialog");
    expect(leverageSheet.dataset.presentation).toBe("sheet");
    expect(leverageSheet.dataset.sheet).toBe("leverage");
    const leverage = within(leverageSheet);

    leverage.getByRole("heading", { name: "Leverage" });
    leverage.getByRole("spinbutton", { name: "Leverage" });
    expect(leverage.queryByRole("button", { name: "Use cross margin" }) === null).toBe(true);

    fireEvent.click(leverage.getByRole("button", { name: "Close" }));
    expect(view.queryByRole("dialog") === null).toBe(true);

    fireEvent.click(panel.getByRole("checkbox", { name: /Reduce Only/ }));
    expect(probe(view).reduceOnly).toBe("true");
    fireEvent.click(panel.getByRole("checkbox", { name: /Take Profit/ }));
    expect(probe(view).showTpSl).toBe("true");
    panel.getByLabelText("Take profit price");
    panel.getByLabelText("Stop loss price");
    expect(probe(view).side).toBe("buy");
  });

  test("keeps shared state across the two settings sheets with the summary inline", () => {
    const view = renderQuick();
    const panel = quick(view);

    fireEvent.click(sideButton(quickRoot(view), "sell"));
    fireEvent.change(panel.getByRole("combobox", { name: "Order type" }), {
      target: { value: "limit" },
    });
    fireEvent.change(panel.getByLabelText("Price"), { target: { value: "120" } });
    fireEvent.change(panel.getByLabelText(/^Size \(/), { target: { value: "240" } });

    expect(view.getAllByRole("combobox", { name: "Order type" })).toHaveLength(1);
    expect(view.queryByRole("tablist") === null).toBe(true);
    expect(panel.queryByRole("button", { name: "Advanced" }) === null).toBe(true);

    panel.getByText("Order value");
    panel.getByText("$240.00");
    panel.getByText("Margin required");
    panel.getByText("$12.00");

    expect(probe(view).side).toBe("sell");
    expect(probe(view).orderType).toBe("limit");
    expect(probe(view).price).toBe("120");
    expect(probe(view).size).toBe("240");

    fireEvent.click(panel.getByRole("button", { name: "Margin mode Cross" }));
    const modeSheet = view.getByRole("dialog");
    expect(modeSheet.dataset.sheet).toBe("margin-mode");
    expect(within(modeSheet).queryByRole("combobox", { name: "Order type" }) === null).toBe(true);
    fireEvent.click(within(modeSheet).getByRole("button", { name: "Close" }));
    expect(view.queryByRole("dialog") === null).toBe(true);

    fireEvent.click(panel.getByRole("button", { name: "Leverage 20x" }));
    const leverageSheet = view.getByRole("dialog");
    expect(leverageSheet.dataset.sheet).toBe("leverage");
    expect(within(leverageSheet).queryByRole("combobox", { name: "Order type" }) === null).toBe(
      true,
    );

    expect(walletMounts.filter((key) => key === TRADE_ORDER_FORM_KEY)).toHaveLength(1);

    fireEvent.click(within(leverageSheet).getByRole("button", { name: "Close" }));
    expect(view.queryByRole("dialog") === null).toBe(true);
    expect(probe(view).side).toBe("sell");
    expect((panel.getByLabelText(/^Size \(/) as HTMLInputElement).value).toBe("240");
  });

  test("places from the compact form with TP/SL set inline", () => {
    const view = renderQuick();
    const panel = quick(view);

    fireEvent.click(sideButton(quickRoot(view), "sell"));
    fireEvent.change(panel.getByRole("combobox", { name: "Order type" }), {
      target: { value: "limit" },
    });
    fireEvent.change(panel.getByLabelText("Price"), { target: { value: "120" } });
    fireEvent.change(panel.getByLabelText(/^Size \(/), { target: { value: "240" } });

    fireEvent.click(panel.getByRole("checkbox", { name: /Take Profit/ }));
    fireEvent.change(panel.getByLabelText("Take profit price"), { target: { value: "130" } });
    expect(probe(view).showTpSl).toBe("true");
    expect(panel.queryByRole("button", { name: "Place Order" }) === null).toBe(true);

    fireEvent.click(panel.getByRole("button", { name: "Sell BTC" }));

    expect(submitSpy).toHaveBeenCalledTimes(1);
    const payload = submitSpy.mock.calls[0]?.[0] as PlaceOrderRequest;
    expect(payload.orders).toHaveLength(2);
    expect(payload.orders[0]).toMatchObject({
      symbol: SYMBOL,
      side: "sell",
      price: "120",
      reduceOnly: false,
      orderType: { kind: "limit", timeInForce: "GTC" },
    });
    expect(payload.orders[1]).toMatchObject({
      symbol: SYMBOL,
      side: "buy",
      price: "130",
      reduceOnly: true,
      orderType: { kind: "trigger", isMarket: true, triggerPrice: "130", tpsl: "tp" },
    });
  });

  test("applies margin mode and leverage from their sheets to the shared controller", () => {
    const view = renderQuick();
    const panel = quick(view);

    fireEvent.click(panel.getByRole("button", { name: "Leverage 20x" }));
    const leverageSheet = within(view.getByRole("dialog"));
    leverageSheet.getByRole("spinbutton", { name: "Leverage" });
    leverageSheet.getByRole("button", { name: "Set 20× leverage" });
    fireEvent.click(leverageSheet.getByRole("button", { name: "Close" }));
    expect(panel.getByRole("button", { name: "Leverage 20x" })).toBeDefined();
    expect(view.queryByRole("dialog") === null).toBe(true);

    fireEvent.click(panel.getByRole("button", { name: "Margin mode Cross" }));
    const modeSheet = within(view.getByRole("dialog"));

    fireEvent.click(modeSheet.getByRole("button", { name: "Use isolated margin" }));
    fireEvent.click(modeSheet.getByRole("button", { name: "Set isolated" }));

    expect(panel.getByRole("button", { name: "Margin mode Isolated" })).toBeDefined();
    expect(view.queryByRole("dialog") === null).toBe(true);
    expect(probe(view).side).toBe("buy");
  });

  test("gates the single CTA on the wallet and sign-in with the shared account action", () => {
    ownAddress = undefined;
    const disconnected = renderQuick();

    expect(within(quickRoot(disconnected)).queryByText("Connect a wallet to trade") === null).toBe(
      true,
    );
    fireEvent.click(quick(disconnected).getByRole("button", { name: "Connect Wallet" }));
    expect(openedWallet).toEqual([TRADE_ORDER_FORM_KEY]);
    disconnected.unmount();

    ownAddress = OWN;
    useAuthStore.setState({ token: null, isAuthenticated: false });
    const anonymous = renderQuick();

    fireEvent.click(quick(anonymous).getByRole("button", { name: "Sign In" }));
    expect(openedWallet).toEqual([TRADE_ORDER_FORM_KEY, TRADE_ORDER_FORM_KEY]);
    anonymous.unmount();

    useAuthStore.setState({ token: "test-token", isAuthenticated: true });
    const ready = renderQuick();

    quick(ready).getByRole("button", { name: "Buy BTC" });
    expect(quick(ready).queryByRole("button", { name: "Connect Wallet" }) === null).toBe(true);
    expect(quick(ready).queryByRole("button", { name: "Sign In" }) === null).toBe(true);
  });
});
