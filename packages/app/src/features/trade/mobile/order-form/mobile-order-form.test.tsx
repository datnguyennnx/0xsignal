/// <reference types="bun-types" />
import "../../../../../test/setup";

import { afterAll, afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { act, fireEvent, within } from "@testing-library/react";
import { useEffect, useState } from "react";

import type { PlaceOrderRequest } from "@/services/api";

import { stubModule } from "../../../../../test/isolate";
import { cleanup, renderDom } from "../../../../../test/render";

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
let walletMounts: string[] = [];

function CountingWalletMount({ mountKey }: { readonly mountKey: string }) {
  useEffect(() => {
    walletMounts.push(mountKey);
  }, [mountKey]);
  return null;
}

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
  useIsSigningDisabled: () => false,
}));

const walletLoaderStub = stubModule(walletLoaderModule, () => ({
  ConnectWalletMount: CountingWalletMount,
}));

const TRADE_ORDER_FORM_KEY = walletLoaderModule.CONNECT_WALLET_KEYS.tradeOrderForm;

const orderFormStateModule = await import("@/features/trade/components/order-form-state");
const realUseOrderFormState = orderFormStateModule.useOrderFormState;

function useCountedOrderFormState(options: Parameters<typeof realUseOrderFormState>[0]) {
  const state = realUseOrderFormState(options);
  useEffect(() => {
    stateOwners += 1;
    return () => {
      stateOwners -= 1;
    };
  }, []);
  return state;
}

const orderFormStateStub = stubModule(orderFormStateModule, () => ({
  useOrderFormState: useCountedOrderFormState,
}));

const { OrderFormPanel } = await import("@/features/trade/components/order-form-panel");
const { OrderFormControllerProvider, useOrderFormController } =
  await import("@/features/trade/components/order-form-controller");
const { OrderEntrySheet } = await import("@/features/trade/mobile/order-entry-sheet");

type View = ReturnType<typeof renderDom>;
type Side = "buy" | "sell";

function probe(view: View): DOMStringMap {
  return view.getByTestId("controller-probe").dataset;
}

function inlinePanel(view: View): HTMLElement {
  return view.getByTestId("inline-panel");
}

function sheetDialog(view: View): HTMLElement {
  const dialog = view.getByRole("dialog");
  expect(dialog.dataset.presentation).toBe("sheet");
  return dialog;
}

function pressed(container: HTMLElement, side: Side): boolean {
  const name = side === "buy" ? /^Buy/ : /^Sell/;
  return within(container).getByRole("button", { name }).getAttribute("aria-pressed") === "true";
}

function entrySidePressed(view: View, side: Side): boolean {
  const entry = within(sheetDialog(view));
  const group = entry.getByRole("group", { name: "Order side" });
  return (
    within(group)
      .getByRole("button", { name: side === "buy" ? "Buy" : "Sell" })
      .getAttribute("aria-pressed") === "true"
  );
}

function dialogBySheet(view: View, sheet: string): HTMLElement | undefined {
  return view.getAllByRole("dialog").find((element) => element.dataset.sheet === sheet);
}

/** A dismissible sheet owns a drag handle and no header close; Escape and the scrim still dismiss. */
function assertSheetChrome(sheet: HTMLElement): void {
  expect(within(sheet).queryByRole("button", { name: /^close$/i })).toBeNull();
  expect(sheet.querySelector('[data-slot="sheet-header-close"]')).toBeNull();
  expect(sheet.querySelector("[data-sheet-drag-handle]")).not.toBeNull();
}

function dismissSheet(sheet: HTMLElement): void {
  fireEvent.keyDown(sheet, { key: "Escape" });
}

function orderTypeTrigger(container: HTMLElement): HTMLElement {
  return within(container).getByRole("button", { name: /^Order type: / });
}

async function settle(): Promise<void> {
  await act(async () => {
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve());
    });
  });
}

function ControllerProbe() {
  const {
    side,
    orderType,
    size,
    price,
    reduceOnly,
    showTpSl,
    tpPrice,
    tpPercent,
    slPrice,
    setSide,
  } = useOrderFormController();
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
        data-tp-price={tpPrice}
        data-tp-percent={tpPercent}
        data-sl-price={slPrice}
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

function SheetDoor({ initialSide, initiallyOpen }: { initialSide?: Side; initiallyOpen: boolean }) {
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Open order entry
      </button>
      <OrderEntrySheet
        open={open}
        onOpenChange={setOpen}
        {...(initialSide === undefined ? {} : { initialSide })}
      />
    </div>
  );
}

function ProviderHarness({
  sheet,
  initialSide,
}: {
  readonly sheet: "open" | "closed";
  readonly initialSide?: Side;
}) {
  return (
    <OrderFormControllerProvider symbol={SYMBOL} assetIndex={0} markPrice={MARK_PRICE}>
      <div data-testid="inline-panel" data-density="full">
        <OrderFormPanel density="full" />
      </div>
      <SheetDoor
        {...(initialSide === undefined ? {} : { initialSide })}
        initiallyOpen={sheet === "open"}
      />
      <ControllerProbe />
    </OrderFormControllerProvider>
  );
}

function renderProvider(options: { sheet: "open" | "closed"; initialSide?: Side }): View {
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

describe("mobile order form over the shared controller", () => {
  test("owns one state and shares every control between the inline panel and the compact entry sheet", async () => {
    const view = renderProvider({ sheet: "open" });
    expect(stateOwners).toBe(1);
    expect(walletMounts.filter((key) => key === TRADE_ORDER_FORM_KEY)).toHaveLength(1);

    const inline = within(inlinePanel(view));
    const entry = within(sheetDialog(view));

    inline.getByRole("button", { name: "Cross" });
    inline.getByRole("button", { name: "20x" });
    inline.getByRole("button", { name: /^Buy/ });
    inline.getByRole("combobox", { name: "Size asset" });
    inline.getByRole("slider");
    inline.getByText("Order Value");
    inline.getByText("Margin Required");
    inline.getByRole("tab", { name: "Market" });
    inline.getByRole("spinbutton", { name: "Size percentage" });

    entry.getByRole("group", { name: "Order side" });
    entry.getByLabelText("Price");
    entry.getByLabelText(/^Size \(/);
    entry.getByRole("button", { name: "Margin mode Cross" });
    entry.getByRole("button", { name: "Leverage 20x" });
    expect(entry.queryByRole("button", { name: /^Risk/ }) === null).toBe(true);
    expect(entry.queryByRole("button", { name: "Advanced" }) === null).toBe(true);

    const entryPrice = entry.getByLabelText("Price") as HTMLInputElement;
    expect(entryPrice.className).toContain("text-[length:var(--text-title-lg)]");
    const entrySize = entry.getByRole("spinbutton", { name: /^Size \(/ });
    expect(entrySize.className).toContain("text-[length:var(--text-title-lg)]");
    // Contract update: the asset list opens the card sheet, so the trigger is a dialog button.
    const entrySizeAsset = entry.getByRole("button", { name: "Size asset: USDC" });
    expect(entrySizeAsset.getAttribute("aria-haspopup")).toBe("dialog");
    expect(entrySizeAsset.className).toContain("text-[length:var(--text-data)]");
    expect(entrySizeAsset.className).not.toContain("text-[11px]");

    fireEvent.click(entrySizeAsset);
    const assetSheet = view.getByRole("dialog", { name: "Size asset" });
    expect(assetSheet.dataset.presentation).toBe("sheet");
    expect(view.queryByRole("menu")).toBeNull();
    const assetGroup = within(assetSheet).getByRole("radiogroup", { name: "Size asset" });
    expect(
      within(assetGroup)
        .getAllByRole("radio")
        .map((item) => item.closest("label")?.textContent),
    ).toEqual(["USDC", "HYPE"]);
    expect(
      (within(assetGroup).getByRole("radio", { name: "USDC" }) as HTMLInputElement).checked,
    ).toBe(true);
    expect(view.getAllByRole("dialog")).toHaveLength(2);
    fireEvent.keyDown(assetSheet, { key: "Escape" });
    await settle();
    expect(view.getAllByRole("dialog")).toHaveLength(1);
    expect(entrySizeAsset.getAttribute("aria-expanded")).toBe("false");

    const entryType = orderTypeTrigger(sheetDialog(view));
    expect(entryType.dataset.slot).toBe("picker-trigger");
    expect(entryType.getAttribute("aria-haspopup")).toBe("dialog");
    expect(entryType.getAttribute("aria-expanded")).toBe("false");
    expect(entryType.getAttribute("aria-label")).toBe("Order type: Market");
    expect(entry.queryByRole("radiogroup", { name: "Order type" }) === null).toBe(true);
    expect(entry.queryByRole("listbox") === null).toBe(true);
    expect(entry.queryByRole("combobox", { name: "Order type" }) === null).toBe(true);

    fireEvent.click(inline.getByRole("button", { name: /^Sell/ }));
    expect(probe(view).side).toBe("sell");
    expect(pressed(inlinePanel(view), "sell")).toBe(true);
    expect(entrySidePressed(view, "sell")).toBe(true);

    fireEvent.click(inline.getByRole("tab", { name: "Limit" }));
    expect(probe(view).orderType).toBe("limit");
    expect(entryType.getAttribute("aria-label")).toBe("Order type: Limit");
    inline.getByLabelText("Price");

    fireEvent.click(entryType);
    const typeSheet = view.getByRole("dialog", { name: "Order type" });
    expect(typeSheet.dataset.presentation).toBe("sheet");
    expect(view.queryByRole("menu")).toBeNull();
    const typeGroup = within(typeSheet).getByRole("radiogroup", { name: "Order type" });
    expect(
      within(typeGroup)
        .getAllByRole("radio")
        .map((item) => item.closest("label")?.textContent),
    ).toEqual(["Market", "Limit"]);
    const limitRadio = within(typeGroup).getByRole("radio", {
      name: "Limit",
    }) as HTMLInputElement;
    expect(limitRadio.checked).toBe(true);
    const limitCard = limitRadio.closest<HTMLElement>('[data-slot="choice-card"]');
    expect(limitCard?.className).toContain("border-(--choice-card-border-selected)");
    expect(limitCard?.className).toContain("bg-(--choice-card-fill-selected)");
    expect(limitCard?.querySelector('[data-slot="choice-card-check"]')).toBeNull();
    expect(
      (within(typeGroup).getByRole("radio", { name: "Market" }) as HTMLInputElement).checked,
    ).toBe(false);
    fireEvent.click(within(typeGroup).getByRole("radio", { name: "Market" }));
    await settle();
    expect(probe(view).orderType).toBe("market");
    expect(entryType.getAttribute("aria-label")).toBe("Order type: Market");
    expect(view.queryByRole("dialog", { name: "Order type" }) === null).toBe(true);
    expect(inline.queryByLabelText("Price") === null).toBe(true);

    fireEvent.click(entryType);
    fireEvent.click(
      within(view.getByRole("dialog", { name: "Order type" })).getByRole("radio", {
        name: "Limit",
      }),
    );
    await settle();
    expect(probe(view).orderType).toBe("limit");
    expect(entryType.getAttribute("aria-label")).toBe("Order type: Limit");
    inline.getByLabelText("Price");

    fireEvent.change(inline.getByLabelText("Price"), { target: { value: "120" } });
    fireEvent.change(inline.getByLabelText(/^Size \(/), { target: { value: "240" } });
    expect(probe(view).price).toBe("120");
    expect(probe(view).size).toBe("240");
    expect((entry.getByLabelText("Price") as HTMLInputElement).value).toBe("120");
    expect((entry.getByLabelText(/^Size \(/) as HTMLInputElement).value).toBe("240");

    entry.getByText("Order value");
    entry.getByText("$240.00");
    entry.getByText("Margin required");
    entry.getByText("$12.00");

    fireEvent.click(entry.getByRole("checkbox", { name: /Reduce Only/i }));
    expect(probe(view).reduceOnly).toBe("true");
    expect(
      (inline.getByRole("checkbox", { name: /Reduce Only/i }) as HTMLInputElement).checked,
    ).toBe(true);

    expect(entry.queryByRole("checkbox", { name: /Take Profit/ }) === null).toBe(true);
    expect(entry.queryByLabelText("Take profit price") === null).toBe(true);
    expect(entry.queryByLabelText("Stop loss price") === null).toBe(true);

    const tpSlTrigger = entry.getByRole("button", { name: /^TP\/SL/ });
    expect(tpSlTrigger.getAttribute("aria-haspopup")).toBe("dialog");
    expect(tpSlTrigger.getAttribute("aria-expanded")).toBe("false");
    expect(tpSlTrigger.textContent ?? "").toContain("TP/SL");
    expect(tpSlTrigger.textContent ?? "").not.toContain("Off");

    fireEvent.click(tpSlTrigger);
    expect(probe(view).showTpSl).toBe("true");
    expect(probe(view).reduceOnly).toBe("false");
    expect(
      (inline.getByRole("checkbox", { name: /Reduce Only/i }) as HTMLInputElement).checked,
    ).toBe(false);
    expect(
      (inline.getByRole("checkbox", { name: /Take Profit/ }) as HTMLInputElement).checked,
    ).toBe(true);
    expect(tpSlTrigger.getAttribute("aria-expanded")).toBe("true");

    const tpSlDialog = dialogBySheet(view, "tp-sl");
    expect(tpSlDialog).toBeDefined();
    const sheetRoot = tpSlDialog as HTMLElement;
    expect(sheetRoot.dataset.presentation).toBe("sheet");
    expect(sheetRoot.dataset.detent).toBe("medium");
    expect(sheetRoot.querySelector("[data-sheet-footer]") === null).toBe(true);
    assertSheetChrome(sheetRoot);

    const tpSl = within(sheetRoot);
    tpSl.getByRole("heading", { name: "Take Profit / Stop Loss" });
    tpSl.getByRole("heading", { name: "Take Profit" });
    tpSl.getByRole("heading", { name: "Stop Loss" });

    const tpPrice = tpSl.getByLabelText("Take profit price") as HTMLInputElement;
    const tpGain = tpSl.getByLabelText("Take profit gain percent");
    const slPrice = tpSl.getByLabelText("Stop loss price") as HTMLInputElement;
    const slLoss = tpSl.getByLabelText("Stop loss percent");

    const tpPair = tpPrice.closest(".grid") as HTMLElement;
    expect(tpPrice.closest(".grid")).toBe(tpGain.closest(".grid"));
    expect(slPrice.closest(".grid")).toBe(slLoss.closest(".grid"));
    expect(tpPair).not.toBe(slPrice.closest(".grid"));
    expect(tpPair.className).toContain("grid-cols-[1.6fr_1fr]");
    expect(tpPair.textContent ?? "").toContain("%");

    const saveTpSl = tpSl.getByRole("button", { name: "Save" }) as HTMLButtonElement;
    expect(saveTpSl.disabled).toBe(true);
    expect(saveTpSl.parentElement?.className ?? "").toContain("sticky bottom-0");

    expect(tpSl.queryByRole("checkbox", { name: /Enable TP\/SL/ }) === null).toBe(true);
    expect(tpPrice.disabled).toBe(false);
    expect(slPrice.disabled).toBe(false);

    fireEvent.change(tpPrice, { target: { value: "90" } });
    expect(probe(view).tpPrice).toBe("90");
    expect(probe(view).tpPercent).toBe("+500.00%");
    expect(saveTpSl.disabled).toBe(false);

    dismissSheet(sheetRoot);
    expect(dialogBySheet(view, "tp-sl")).toBeUndefined();
    expect(tpSlTrigger.getAttribute("aria-expanded")).toBe("false");
    expect(tpSlTrigger.textContent ?? "").toContain("TP");

    fireEvent.click(tpSlTrigger);
    const reopenedSheet = dialogBySheet(view, "tp-sl") as HTMLElement;
    const reopened = within(reopenedSheet);
    expect((reopened.getByLabelText("Take profit price") as HTMLInputElement).value).toBe("90");
    expect(probe(view).tpPercent).toBe("+500.00%");

    fireEvent.change(reopened.getByLabelText("Take profit gain percent"), {
      target: { value: "50" },
    });
    expect(probe(view).tpPercent).toBe("50");
    expect(Number(probe(view).tpPrice!.replaceAll(/[^0-9.]/g, ""))).toBeCloseTo(117);

    fireEvent.change(reopened.getByLabelText("Take profit price"), { target: { value: "" } });
    fireEvent.change(reopened.getByLabelText("Stop loss price"), { target: { value: "110" } });
    expect(probe(view).tpPercent).toBe("");
    expect(probe(view).slPrice).toBe("110");

    const saveReopened = reopened.getByRole("button", { name: "Save" }) as HTMLButtonElement;
    expect(saveReopened.disabled).toBe(false);
    fireEvent.click(saveReopened);
    expect(dialogBySheet(view, "tp-sl")).toBeUndefined();
    expect(tpSlTrigger.getAttribute("aria-expanded")).toBe("false");
    expect(tpSlTrigger.textContent ?? "").toContain("SL");

    const entrySheet = sheetDialog(view);
    assertSheetChrome(entrySheet);
    dismissSheet(entrySheet);
    expect(view.queryByRole("dialog") === null).toBe(true);
  });

  test("controller setSide drives the inline panel and the entry sheet side toggle", () => {
    const view = renderProvider({ sheet: "open" });

    fireEvent.click(view.getByRole("button", { name: "Set controller side sell" }));
    expect(probe(view).side).toBe("sell");
    expect(pressed(inlinePanel(view), "sell")).toBe(true);
    expect(entrySidePressed(view, "sell")).toBe(true);
    const sheetType = orderTypeTrigger(sheetDialog(view));
    expect(sheetType.getAttribute("aria-label")).toBe("Order type: Market");
    expect(sheetType.getAttribute("aria-haspopup")).toBe("dialog");

    fireEvent.click(view.getByRole("button", { name: "Set controller side buy" }));
    expect(probe(view).side).toBe("buy");
    expect(pressed(inlinePanel(view), "buy")).toBe(true);
    expect(entrySidePressed(view, "buy")).toBe(true);
  });

  test("opens margin mode and leverage as one sheet at a time over the shared controller", () => {
    const view = renderProvider({ sheet: "open" });
    const entry = within(sheetDialog(view));

    fireEvent.click(entry.getByRole("button", { name: "Margin mode Cross" }));
    const modeSheet = dialogBySheet(view, "margin-mode");
    expect(modeSheet).toBeDefined();
    expect(dialogBySheet(view, "leverage")).toBeUndefined();
    assertSheetChrome(modeSheet as HTMLElement);
    const mode = within(modeSheet as HTMLElement);
    mode.getByRole("button", { name: "Use cross margin" });
    mode.getByRole("button", { name: "Use isolated margin" });
    dismissSheet(modeSheet as HTMLElement);
    expect(view.getAllByRole("dialog")).toHaveLength(1);

    fireEvent.click(entry.getByRole("button", { name: "Leverage 20x" }));
    const leverageSheet = dialogBySheet(view, "leverage");
    expect(leverageSheet).toBeDefined();
    expect(dialogBySheet(view, "margin-mode")).toBeUndefined();
    assertSheetChrome(leverageSheet as HTMLElement);
    const leverage = within(leverageSheet as HTMLElement);
    const leverageInput = leverage.getByRole("spinbutton", {
      name: "Leverage",
    }) as HTMLInputElement;
    expect(leverageInput.value).toBe("20");
    leverage.getByRole("slider", { name: "Leverage" });
    fireEvent.click(leverage.getByRole("button", { name: "Increase leverage" }));
    expect(leverageInput.value).toBe("21");
    fireEvent.click(leverage.getByRole("button", { name: "20×" }));
    expect(leverageInput.value).toBe("20");
    expect(leverage.getByRole("button", { name: "20×" }).getAttribute("aria-pressed")).toBe("true");
    dismissSheet(leverageSheet as HTMLElement);
    expect(view.getAllByRole("dialog")).toHaveLength(1);

    fireEvent.click(entry.getByRole("button", { name: "Margin mode Cross" }));
    const reopenedMode = within(dialogBySheet(view, "margin-mode") as HTMLElement);
    fireEvent.click(reopenedMode.getByRole("button", { name: "Use isolated margin" }));
    fireEvent.click(reopenedMode.getByRole("button", { name: "Set isolated" }));
    entry.getByRole("button", { name: "Margin mode Isolated" });
  });

  test("uses the sheet presentation and preserves shared state on close and reopen", () => {
    const view = renderProvider({ sheet: "closed", initialSide: "sell" });
    fireEvent.click(view.getByRole("button", { name: "Open order entry" }));
    const entry = sheetDialog(view);
    const inline = within(inlinePanel(view));

    within(entry).getByRole("button", { name: "Margin mode Cross" });
    within(entry).getByRole("button", { name: "Leverage 20x" });
    expect(pressed(inlinePanel(view), "sell")).toBe(true);
    expect(entrySidePressed(view, "sell")).toBe(true);

    fireEvent.change(inline.getByLabelText(/^Size \(/), { target: { value: "123" } });

    within(entry).getByText("Order value");
    within(entry).getByText("$123.00");

    assertSheetChrome(entry);
    dismissSheet(entry);
    expect(view.queryByRole("dialog") === null).toBe(true);
    expect(probe(view).side).toBe("sell");
    expect(probe(view).size).toBe("123");

    fireEvent.click(view.getByRole("button", { name: "Open order entry" }));
    const reopened = sheetDialog(view);
    within(reopened).getByRole("button", { name: "Margin mode Cross" });
    within(reopened).getByText("Order value");
    within(reopened).getByText("$123.00");
    expect(pressed(inlinePanel(view), "sell")).toBe(true);
    expect((inline.getByLabelText(/^Size \(/) as HTMLInputElement).value).toBe("123");
  });

  test("the inline CTA submits shared state set from the entry sheet risk fields once per click", () => {
    const view = renderProvider({ sheet: "open" });
    const inline = within(inlinePanel(view));
    const entry = within(sheetDialog(view));

    fireEvent.click(inline.getByRole("button", { name: /^Sell/ }));
    fireEvent.click(inline.getByRole("tab", { name: "Limit" }));
    fireEvent.change(inline.getByLabelText("Price"), { target: { value: "120" } });
    fireEvent.change(inline.getByLabelText(/^Size \(/), { target: { value: "240" } });

    fireEvent.click(entry.getByRole("button", { name: /^TP\/SL/ }));
    expect(probe(view).showTpSl).toBe("true");
    expect(entry.queryByRole("button", { name: "Place Order" }) === null).toBe(true);

    const tpSlDialog = dialogBySheet(view, "tp-sl");
    expect(tpSlDialog).toBeDefined();
    const tpSl = within(tpSlDialog as HTMLElement);
    fireEvent.change(tpSl.getByLabelText("Take profit price"), { target: { value: "130" } });
    expect(probe(view).showTpSl).toBe("true");
    expect(tpSl.queryByRole("button", { name: "Place Order" }) === null).toBe(true);
    dismissSheet(tpSlDialog as HTMLElement);
    expect(dialogBySheet(view, "tp-sl")).toBeUndefined();
    const entrySheet = sheetDialog(view);
    assertSheetChrome(entrySheet);
    dismissSheet(entrySheet);

    fireEvent.click(inline.getByRole("button", { name: "Place Order" }));
    expect(submitSpy).toHaveBeenCalledTimes(1);

    const payload = submitSpy.mock.calls[0]?.[0] as PlaceOrderRequest;
    expect(payload.orders).toHaveLength(2);
    expect(payload.orders[0]).toMatchObject({
      symbol: SYMBOL,
      side: "sell",
      price: "120",
      orderType: { kind: "limit", timeInForce: "GTC" },
    });
    expect(payload.orders[0]?.quantity).toBe("2.4");
    expect(payload.orders[1]).toMatchObject({
      symbol: SYMBOL,
      side: "buy",
      price: "130",
      reduceOnly: true,
      orderType: { kind: "trigger", isMarket: true, triggerPrice: "130", tpsl: "tp" },
    });
  });
});
