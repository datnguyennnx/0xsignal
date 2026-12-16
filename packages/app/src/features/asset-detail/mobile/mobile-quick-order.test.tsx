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

const dialogBySheet = (view: View, sheet: string): HTMLElement | undefined =>
  view.getAllByRole("dialog").find((element) => element.dataset.sheet === sheet);

/** A dismissible sheet owns a drag handle and no header close; Escape and the scrim still dismiss. */
const assertSheetChrome = (sheet: HTMLElement): void => {
  expect(within(sheet).queryByRole("button", { name: /^close$/i })).toBeNull();
  expect(sheet.querySelector('[data-slot="sheet-header-close"]')).toBeNull();
  expect(sheet.querySelector("[data-sheet-drag-handle]")).not.toBeNull();
};

const dismissSheet = (sheet: HTMLElement): void => {
  fireEvent.keyDown(sheet, { key: "Escape" });
};

const probe = (view: View): DOMStringMap => view.getByTestId("controller-probe").dataset;

const sideGroup = (container: HTMLElement): HTMLElement =>
  within(container).getByRole("group", { name: "Order side" });

const sideButton = (container: HTMLElement, side: Side): HTMLElement =>
  within(sideGroup(container)).getByRole("button", { name: side === "buy" ? "Buy" : "Sell" });

const pressed = (container: HTMLElement, side: Side): boolean =>
  sideButton(container, side).getAttribute("aria-pressed") === "true";

const orderTypeTrigger = (container: HTMLElement): HTMLElement =>
  within(container).getByRole("button", { name: /^Order type: / });

const chooseOrderType = (container: HTMLElement, option: "Market" | "Limit"): void => {
  fireEvent.click(orderTypeTrigger(container));
  const sheet = document.querySelector<HTMLElement>('[data-presentation="sheet"]');
  if (sheet === null) throw new Error("order type card sheet did not open");
  fireEvent.click(within(sheet).getByRole("radio", { name: option }));
};

beforeEach(() => {
  walletMounts = [];
  ownAddress = OWN;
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
    expect(panel.queryByRole("combobox", { name: "Order type" }) === null).toBe(true);
    const orderType = orderTypeTrigger(root);
    expect(orderType.dataset.slot).toBe("picker-trigger");
    expect(orderType.getAttribute("aria-haspopup")).toBe("dialog");
    expect(orderType.getAttribute("aria-expanded")).toBe("false");
    expect(orderType.getAttribute("aria-label")).toBe("Order type: Market");
    expect(panel.queryByRole("radiogroup", { name: "Order type" }) === null).toBe(true);
    expect(panel.queryByRole("listbox") === null).toBe(true);

    const price = panel.getByLabelText("Price") as HTMLInputElement;
    expect(price.disabled).toBe(true);
    expect(price.placeholder).toBe("Market price");
    expect(price.className).toContain("text-[length:var(--text-title-lg)]");

    const fields = root.querySelectorAll<HTMLElement>("fieldset")[1]!;
    expect(fields.className).toContain("flex-col");
    expect(sideGroup(root).parentElement).toBe(fields);
    expect(fields.contains(price)).toBe(true);

    panel.getByRole("button", { name: "Size asset: USDC" });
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
    expect(settings.className).toContain("grid-cols-2");
    for (const chip of [modeChip, leverageChip]) {
      expect(chip.className).toContain("text-[length:var(--text-data)]");
    }
    expect(panel.queryByRole("button", { name: /^Risk/ }) === null).toBe(true);
    expect(panel.queryByRole("button", { name: "Advanced" }) === null).toBe(true);

    const side = sideGroup(root);
    const buyButton = within(side).getByRole("button", { name: "Buy" });
    expect(buyButton.className).toContain("text-[length:var(--text-data)]");

    const sizeInput = panel.getByRole("spinbutton", { name: /^Size \(/ });
    expect(sizeInput.className).toContain("text-[length:var(--text-title-lg)]");
    const unitSelect = panel.getByRole("button", { name: "Size asset: USDC" });
    expect(unitSelect.getAttribute("aria-haspopup")).toBe("dialog");
    expect(unitSelect.className).toContain("text-[length:var(--text-data)]");
    expect(unitSelect.className).not.toContain("text-[11px]");

    const cta = panel.getByRole("button", { name: "Buy BTC" });
    expect(cta.className).toContain("text-[length:var(--text-title)]");

    const tpSlChip = panel.getByRole("button", { name: /^TP\/SL/ });
    expect(tpSlChip.getAttribute("aria-haspopup")).toBe("dialog");
    expect(tpSlChip.getAttribute("aria-expanded")).toBe("false");
    expect(tpSlChip.textContent ?? "").toContain("TP/SL");
    expect(tpSlChip.textContent ?? "").not.toContain("Off");
    expect(panel.queryByRole("checkbox", { name: /Take Profit/ }) === null).toBe(true);
    expect(tpSlChip.className).toContain("text-[length:var(--text-data)]");
    const tpSlLabel = Array.from(tpSlChip.querySelectorAll<HTMLElement>("*")).some((element) =>
      element.className.includes("text-[length:var(--text-label)]"),
    );
    expect(tpSlLabel).toBe(true);
    expect(panel.queryByLabelText("Take profit price") === null).toBe(true);
    expect(panel.queryByLabelText("Stop loss price") === null).toBe(true);

    expect(panel.queryAllByRole("radio", { name: /^(Market|Limit)$/ })).toHaveLength(0);
    expect(orderType.getAttribute("aria-label")).toBe("Order type: Market");
    expect(fields.contains(orderType)).toBe(true);

    chooseOrderType(root, "Limit");
    expect(probe(view).orderType).toBe("limit");
    expect(orderType.getAttribute("aria-label")).toBe("Order type: Limit");
    expect(panel.queryByRole("listbox") === null).toBe(true);
    expect(view.queryByRole("dialog") === null).toBe(true);
    const limitPrice = panel.getByLabelText("Price") as HTMLInputElement;
    expect(limitPrice.disabled).toBe(false);
    expect(limitPrice.placeholder).toBe("0.00");
    expect(limitPrice.className).toContain("text-[length:var(--text-title)]");
  });

  test("selects the order type from the card sheet", () => {
    const view = renderQuick();
    const root = quickRoot(view);
    const trigger = orderTypeTrigger(root);

    expect(trigger.getAttribute("aria-label")).toBe("Order type: Market");
    fireEvent.click(trigger);
    const sheet = view.getByRole("dialog", { name: "Order type" });
    expect(sheet.dataset.presentation).toBe("sheet");
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(view.queryByRole("menu") === null).toBe(true);
    expect(view.queryByRole("listbox") === null).toBe(true);

    const group = within(sheet).getByRole("radiogroup", { name: "Order type" });
    expect(within(group).getAllByRole("radio")).toHaveLength(2);
    expect((within(group).getByRole("radio", { name: "Market" }) as HTMLInputElement).checked).toBe(
      true,
    );
    fireEvent.click(within(group).getByRole("radio", { name: "Limit" }));
    expect(probe(view).orderType).toBe("limit");
    expect(trigger.getAttribute("aria-label")).toBe("Order type: Limit");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(trigger);
    const reopened = view.getByRole("dialog", { name: "Order type" });
    expect(
      (within(reopened).getByRole("radio", { name: "Limit" }) as HTMLInputElement).checked,
    ).toBe(true);
    fireEvent.click(within(reopened).getByRole("radio", { name: "Market" }));
    expect(probe(view).orderType).toBe("market");
    expect(trigger.getAttribute("aria-label")).toBe("Order type: Market");
  });

  test("opens margin mode and leverage as two separate compact sheets", () => {
    const view = renderQuick();
    const panel = quick(view);

    const settings = panel.getByRole("group", { name: "Order settings" });
    const modeChip = within(settings).getByRole("button", { name: "Margin mode Cross" });
    expect(modeChip.className).toContain("text-[length:var(--text-data)]");
    expect(settings.className).toContain("grid-cols-2");

    fireEvent.click(panel.getByRole("button", { name: "Margin mode Cross" }));

    const modeSheet = view.getByRole("dialog");
    expect(modeSheet.dataset.presentation).toBe("sheet");
    expect(modeSheet.dataset.sheet).toBe("margin-mode");
    assertSheetChrome(modeSheet);
    const mode = within(modeSheet);

    mode.getByRole("heading", { name: "Margin mode" });
    const crossOption = mode.getByRole("button", { name: "Use cross margin" });
    mode.getByRole("button", { name: "Use isolated margin" });
    expect(crossOption.getAttribute("aria-pressed")).toBe("true");
    expect(crossOption.className).toContain("border-(--choice-card-border-selected)");
    expect(crossOption.className).toContain("bg-(--choice-card-fill-selected)");
    expect(crossOption.querySelector("svg")).toBeNull();
    expect(within(crossOption).getByText("Cross").className).toContain(
      "text-[length:var(--text-control)]",
    );
    expect(within(crossOption).getByText("Shared margin across positions.").className).toContain(
      "text-[length:var(--text-data)]",
    );
    mode.getByText("Margin limited to this position.");
    expect(mode.queryByRole("button", { name: /order type|^market/i }) === null).toBe(true);
    expect(mode.queryByRole("button", { name: "Back to advanced" }) === null).toBe(true);

    dismissSheet(modeSheet);
    expect(view.queryByRole("dialog") === null).toBe(true);

    fireEvent.click(panel.getByRole("button", { name: "Leverage 20x" }));

    const leverageSheet = view.getByRole("dialog");
    expect(leverageSheet.dataset.presentation).toBe("sheet");
    expect(leverageSheet.dataset.sheet).toBe("leverage");
    assertSheetChrome(leverageSheet);
    const leverage = within(leverageSheet);

    leverage.getByRole("heading", { name: "Leverage" });
    leverage.getByRole("spinbutton", { name: "Leverage" });
    expect(leverage.getByRole("button", { name: "Set 20× leverage" }).className).toContain(
      "text-[length:var(--text-control)]",
    );
    expect(leverage.queryByRole("button", { name: "Use cross margin" }) === null).toBe(true);

    dismissSheet(leverageSheet);
    expect(view.queryByRole("dialog") === null).toBe(true);

    fireEvent.click(panel.getByRole("checkbox", { name: /Reduce Only/ }));
    expect(probe(view).reduceOnly).toBe("true");
    const tpSlTrigger = panel.getByRole("button", { name: /^TP\/SL/ });
    expect(tpSlTrigger.getAttribute("aria-haspopup")).toBe("dialog");
    expect(tpSlTrigger.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(tpSlTrigger);
    expect(probe(view).showTpSl).toBe("true");
    expect(probe(view).reduceOnly).toBe("false");
    expect(tpSlTrigger.getAttribute("aria-expanded")).toBe("true");
    const tpSl = within(dialogBySheet(view, "tp-sl") as HTMLElement);
    tpSl.getByLabelText("Take profit price");
    tpSl.getByLabelText("Stop loss price");
    expect(probe(view).side).toBe("buy");
  });

  test("keeps shared state across the two settings sheets with the summary inline", () => {
    const view = renderQuick();
    const panel = quick(view);

    fireEvent.click(sideButton(quickRoot(view), "sell"));
    chooseOrderType(quickRoot(view), "Limit");
    fireEvent.change(panel.getByLabelText("Price"), { target: { value: "120" } });
    fireEvent.change(panel.getByLabelText(/^Size \(/), { target: { value: "240" } });

    expect(orderTypeTrigger(quickRoot(view)).getAttribute("aria-label")).toBe("Order type: Limit");
    expect(panel.queryByRole("listbox") === null).toBe(true);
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
    expect(within(modeSheet).queryByRole("button", { name: /order type|^market/i }) === null).toBe(
      true,
    );
    assertSheetChrome(modeSheet);
    dismissSheet(modeSheet);
    expect(view.queryByRole("dialog") === null).toBe(true);

    fireEvent.click(panel.getByRole("button", { name: "Leverage 20x" }));
    const leverageSheet = view.getByRole("dialog");
    expect(leverageSheet.dataset.sheet).toBe("leverage");
    expect(
      within(leverageSheet).queryByRole("button", { name: /order type|^market/i }) === null,
    ).toBe(true);

    expect(walletMounts.filter((key) => key === TRADE_ORDER_FORM_KEY)).toHaveLength(1);

    dismissSheet(leverageSheet);
    expect(view.queryByRole("dialog") === null).toBe(true);
    expect(probe(view).side).toBe("sell");
    expect((panel.getByLabelText(/^Size \(/) as HTMLInputElement).value).toBe("240");
  });

  test("places from the compact form with TP/SL set inline", () => {
    const view = renderQuick();
    const panel = quick(view);

    fireEvent.click(sideButton(quickRoot(view), "sell"));
    chooseOrderType(quickRoot(view), "Limit");
    fireEvent.change(panel.getByLabelText("Price"), { target: { value: "120" } });
    fireEvent.change(panel.getByLabelText(/^Size \(/), { target: { value: "240" } });

    fireEvent.click(panel.getByRole("button", { name: /^TP\/SL/ }));
    expect(probe(view).showTpSl).toBe("true");
    const tpSl = within(dialogBySheet(view, "tp-sl") as HTMLElement);
    fireEvent.change(tpSl.getByLabelText("Take profit price"), { target: { value: "130" } });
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

  test("drives the leverage sheet from its hero stepper, presets and slider", () => {
    const view = renderQuick();
    const panel = quick(view);

    fireEvent.click(panel.getByRole("button", { name: "Leverage 20x" }));
    const leverageSheet = view.getByRole("dialog");
    expect(leverageSheet.dataset.sheet).toBe("leverage");
    assertSheetChrome(leverageSheet);
    const leverage = within(leverageSheet);
    const input = leverage.getByRole("spinbutton", { name: "Leverage" }) as HTMLInputElement;
    expect(input.value).toBe("20");
    expect(input.className).toContain("text-(length:--text-heading)");
    expect(input.className).toContain("bg-transparent");
    leverage.getByText("Max 50×");
    leverage.getByRole("slider", { name: "Leverage" });
    const thumb = leverageSheet.querySelector<HTMLElement>('[data-slot="slider-thumb"]');
    expect(thumb?.className).toContain("size-3.5");
    expect(thumb?.className).toContain("ring-(--border-subtle)");
    expect(thumb?.className).toContain("shadow-(--shadow-e1)");

    const decrease = leverage.getByRole("button", {
      name: "Decrease leverage",
    }) as HTMLButtonElement;
    const increase = leverage.getByRole("button", {
      name: "Increase leverage",
    }) as HTMLButtonElement;
    expect(decrease.disabled).toBe(false);
    expect(increase.disabled).toBe(false);
    fireEvent.click(increase);
    expect(input.value).toBe("21");
    leverage.getByRole("button", { name: "Set 21× leverage" });
    fireEvent.click(decrease);
    expect(input.value).toBe("20");

    const preset10 = leverage.getByRole("button", { name: "10×" });
    expect(preset10.getAttribute("aria-pressed")).toBe("false");
    expect(preset10.className).toContain("aria-pressed:bg-(--selected-fill)");
    fireEvent.click(preset10);
    expect(input.value).toBe("10");
    expect(preset10.getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(leverage.getByRole("button", { name: "1×" }));
    expect(input.value).toBe("1");
    expect(decrease.disabled).toBe(true);
    fireEvent.click(leverage.getByRole("button", { name: "50×" }));
    expect(input.value).toBe("50");
    expect(increase.disabled).toBe(true);

    const endpoints = leverageSheet.querySelector('[data-slot="leverage-endpoints"]');
    expect(endpoints?.textContent).toBe("1×50×");
    leverage.getByText("Max position size decreases the higher your leverage.");
    leverage.getByText("Higher leverage increases the risk of liquidation.");

    fireEvent.click(leverage.getByRole("button", { name: "20×" }));
    expect(input.value).toBe("20");
    dismissSheet(leverageSheet);
    expect(view.queryByRole("dialog") === null).toBe(true);
  });

  test("applies margin mode and leverage from their sheets to the shared controller", () => {
    const view = renderQuick();
    const panel = quick(view);

    fireEvent.click(panel.getByRole("button", { name: "Leverage 20x" }));
    const leverageSheet = view.getByRole("dialog");
    assertSheetChrome(leverageSheet);
    const leverage = within(leverageSheet);
    leverage.getByRole("spinbutton", { name: "Leverage" });
    leverage.getByRole("button", { name: "Set 20× leverage" });
    dismissSheet(leverageSheet);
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

  test("keeps the controller value stable when the provider rerenders with unchanged state", () => {
    const seen: ReturnType<typeof useOrderFormController>[] = [];

    function Probe({ tick }: { readonly tick: number }) {
      seen.push(useOrderFormController());
      return <span data-tick={tick} />;
    }

    function Host({ tick }: { readonly tick: number }) {
      return (
        <OrderFormControllerProvider symbol={SYMBOL} assetIndex={0} markPrice={MARK_PRICE}>
          <Probe tick={tick} />
        </OrderFormControllerProvider>
      );
    }

    const view = renderDom(<Host tick={0} />);
    view.rerender(<Host tick={1} />);

    expect(seen).toHaveLength(2);
    expect(seen[0]).toBe(seen[1]!);
    expect(seen[0]?.setSide).toBe(seen[1]?.setSide);
  });

  test("leaves the single CTA to the account gate until the wallet and session are ready", () => {
    ownAddress = undefined;
    const disconnected = renderQuick();

    expect(within(quickRoot(disconnected)).queryByText("Connect a wallet to trade") === null).toBe(
      true,
    );
    expect(quick(disconnected).queryByRole("button", { name: "Buy BTC" }) === null).toBe(true);
    expect(quick(disconnected).queryByRole("button", { name: "Connect Wallet" }) === null).toBe(
      true,
    );
    disconnected.unmount();

    ownAddress = OWN;
    useAuthStore.setState({ token: null, isAuthenticated: false });
    const anonymous = renderQuick();

    expect(quick(anonymous).queryByRole("button", { name: "Buy BTC" }) === null).toBe(true);
    expect(quick(anonymous).queryByRole("button", { name: "Sign In" }) === null).toBe(true);
    anonymous.unmount();

    useAuthStore.setState({ token: "test-token", isAuthenticated: true });
    const ready = renderQuick();

    quick(ready).getByRole("button", { name: "Buy BTC" });
    expect(quick(ready).queryByRole("button", { name: "Connect Wallet" }) === null).toBe(true);
    expect(quick(ready).queryByRole("button", { name: "Sign In" }) === null).toBe(true);
  });
});
