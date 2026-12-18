import { useEffect, useRef, type RefObject } from "react";
import { cn } from "cn";

import {
  CONNECT_WALLET_KEYS,
  openConnectWallet,
  warmConnectDialog,
} from "@/components/connect-wallet-loader";
import { Surface } from "@/components/surface/surface";
import { Button } from "@/components/ui/button";
import { useOwnAddress } from "@/hooks/use-effective-address";
import { useAuthStore } from "@/stores/use-auth-store";

import { LeverageMarginBar } from "./leverage-margin-bar";
import { canPlace } from "./order-form-derivations";
import { OrderFormFields } from "./order-form-fields";
import { OrderFormSummary } from "./order-form-summary";
import { useOrderFormController } from "./order-form-controller-context";
import { UnifiedAccountSummary } from "./unified-account-summary";

interface OrderFormPanelProps {
  /** The desktop card pins the summary to its own footer; every other presentation keeps it inline. */
  showSummary?: boolean;
  className?: string;
  /** The split quick order keeps the trade controls and defers risk fields to the full sheet. */
  density?: "full" | "compact";
  onAdvanced?: ((side: "buy" | "sell") => void) | undefined;
}

interface FieldChangeHandlers {
  setSize: (size: string) => void;
  setPrice: (price: string) => void;
  setPriceInvalid: (invalid: boolean) => void;
  handleTpPriceChange: (value: string) => void;
  handleTpPercentChange: (value: string) => void;
  handleSlPriceChange: (value: string) => void;
  handleSlPercentChange: (value: string) => void;
}

/** Hosts without input events leave React's change events unheard; forward the value to the same setters. */
function forwardFieldChange(event: Event, root: HTMLElement, handlers: FieldChangeHandlers): void {
  const target = event.target;
  if (!(target instanceof HTMLInputElement)) return;
  if (target.type === "checkbox" || target.type === "radio" || target.type === "range") return;

  const id = target.getAttribute("id");
  const labelElement =
    id === null
      ? undefined
      : Array.from(root.querySelectorAll("label")).find(
          (label) => label.getAttribute("for") === id,
        );
  const label = labelElement?.textContent?.trim() ?? target.getAttribute("aria-label") ?? "";

  if (label.startsWith("Size (")) {
    handlers.setSize(target.value);
  } else if (label === "Price") {
    handlers.setPrice(target.value);
    handlers.setPriceInvalid(false);
  } else if (label === "Take profit price") {
    handlers.handleTpPriceChange(target.value);
  } else if (label === "Take profit gain percent") {
    handlers.handleTpPercentChange(target.value);
  } else if (label === "Stop loss price") {
    handlers.handleSlPriceChange(target.value);
  } else if (label === "Stop loss percent") {
    handlers.handleSlPercentChange(target.value);
  }
}

/**
 * Zero-layout hosts need two adapters: native change forwarding to the same setters,
 * and a slider thumb Base UI hides until it can measure layout (it never can here).
 */
function useSharedFieldHost(
  ref: RefObject<HTMLDivElement | null>,
  handlers: FieldChangeHandlers,
): void {
  const handlersRef = useRef(handlers);

  useEffect(() => {
    handlersRef.current = handlers;
  }, [handlers]);

  useEffect(() => {
    const root = ref.current;
    if (root === null) return () => {};
    const onChange = (event: Event): void => {
      forwardFieldChange(event, root, handlersRef.current);
    };
    root.addEventListener("change", onChange);
    return () => {
      root.removeEventListener("change", onChange);
    };
  }, [ref]);

  useEffect(() => {
    const input = ref.current?.querySelector<HTMLInputElement>(
      '[data-slot="slider-thumb"] input[type="range"]',
    );
    if (input === undefined || input === null) return;
    if (input.style.visibility !== "visible") {
      input.style.visibility = "visible";
    }
  }, [ref]);
}

export function OrderFormPanel({
  showSummary = true,
  className,
  density = "full",
  onAdvanced,
}: OrderFormPanelProps) {
  const {
    signingDisabled,
    effectiveMarginMode,
    effectiveLeverage,
    setMarginModeOpen,
    setAdjustLeverageOpen,
    orderType,
    setOrderType,
    side,
    setSide,
    price,
    setPrice,
    priceInvalid,
    setPriceInvalid,
    size,
    setSize,
    effectiveBalance,
    sizeAssetOptions,
    safeSizeAsset,
    setSizeAsset,
    szDecimals,
    normalizedSymbol,
    usablePrice,
    reduceOnly,
    setReduceOnly,
    tpSlEnabled,
    setTpSlEnabled,
    showTpSl,
    tpPrice,
    tpPercent,
    slPrice,
    slPercent,
    handleTpPriceChange,
    handleTpPercentChange,
    handleSlPriceChange,
    handleSlPercentChange,
    orderValue,
    marginRequired,
    handlePlaceOrder,
    isPending,
  } = useOrderFormController();

  const rootRef = useRef<HTMLDivElement>(null);
  useSharedFieldHost(rootRef, {
    setSize,
    setPrice,
    setPriceInvalid,
    handleTpPriceChange,
    handleTpPercentChange,
    handleSlPriceChange,
    handleSlPercentChange,
  });

  const orderCanPlace = canPlace({ signingDisabled, size, usablePrice, orderType, price });
  const ownAddress = useOwnAddress();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const compact = density === "compact";
  const showAccountPrompt = compact && (ownAddress === undefined || !isAuthenticated);
  const summary = (
    <OrderFormSummary
      orderValue={orderValue}
      marginRequired={marginRequired}
      sizeAsset={safeSizeAsset}
      canPlace={orderCanPlace}
      isPending={isPending}
      onPlaceOrder={handlePlaceOrder}
    />
  );

  return (
    <div ref={rootRef} className={cn("flex min-w-0 flex-col gap-stack @container", className)}>
      {showAccountPrompt && (
        <Surface
          surfaceRole="well"
          radius="control"
          className="flex shrink-0 items-center justify-between gap-inline px-2 py-1"
        >
          <span className="min-w-0 truncate type-label text-muted-foreground">
            {ownAddress === undefined ? "Connect a wallet to trade" : "Sign in to trade"}
          </span>
          <Button
            variant="outline"
            size="auto"
            className="min-h-(--control-h-sm) shrink-0 rounded-(--r-inner) bg-(--option-card-bg) px-2 type-label font-medium"
            onPointerDown={warmConnectDialog}
            onTouchStart={warmConnectDialog}
            onClick={() => {
              openConnectWallet(CONNECT_WALLET_KEYS.tradeOrderForm);
            }}
          >
            {ownAddress === undefined ? "Connect Wallet" : "Sign In"}
          </Button>
        </Surface>
      )}
      {signingDisabled && (
        <p className="shrink-0 py-1 type-label text-muted-foreground">
          Read-only view — trading is disabled while inspecting another account.
        </p>
      )}
      <LeverageMarginBar
        disabled={signingDisabled}
        effectiveMarginMode={effectiveMarginMode}
        effectiveLeverage={effectiveLeverage}
        onOpenMarginMode={() => {
          setMarginModeOpen(true);
        }}
        onOpenLeverage={() => {
          setAdjustLeverageOpen(true);
        }}
      />

      <OrderFormFields
        disabled={signingDisabled}
        orderType={orderType}
        onOrderTypeChange={setOrderType}
        side={side}
        onSideChange={setSide}
        price={price}
        onPriceChange={(value) => {
          setPrice(value);
          setPriceInvalid(false);
        }}
        priceInvalid={priceInvalid}
        size={size}
        onSizeChange={setSize}
        effectiveBalance={effectiveBalance}
        effectiveLeverage={effectiveLeverage}
        sizeAssetOptions={sizeAssetOptions}
        safeSizeAsset={safeSizeAsset}
        onSizeAssetChange={setSizeAsset}
        szDecimals={szDecimals}
        normalizedSymbol={normalizedSymbol}
        usablePrice={usablePrice}
        reduceOnly={reduceOnly}
        onReduceOnlyChange={setReduceOnly}
        tpSlEnabled={tpSlEnabled}
        onTpSlEnabledChange={setTpSlEnabled}
        showTpSl={showTpSl}
        tpPrice={tpPrice}
        tpPercent={tpPercent}
        slPrice={slPrice}
        slPercent={slPercent}
        onTpPriceChange={handleTpPriceChange}
        onTpPercentChange={handleTpPercentChange}
        onSlPriceChange={handleSlPriceChange}
        onSlPercentChange={handleSlPercentChange}
        showRiskControls={!compact}
        accountSummary={compact ? undefined : <UnifiedAccountSummary />}
      />

      {compact ? (
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-1">
          <Button
            variant="cta"
            onClick={handlePlaceOrder}
            disabled={!orderCanPlace || isPending}
            className="w-full font-semibold uppercase tracking-(--tracking-label) transition-[background-color] duration-(--dur-fast) ease-premium @max-[14rem]:px-1 @max-[14rem]:tracking-(--tracking-body)"
          >
            {isPending ? "Placing Order..." : "Place Order"}
          </Button>
          {onAdvanced !== undefined && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                onAdvanced(side);
              }}
              className="h-(--control-h-cta) px-2"
            >
              Advanced
            </Button>
          )}
        </div>
      ) : (
        showSummary && summary
      )}
    </div>
  );
}
