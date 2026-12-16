import { createContext, memo, useContext, useState, type ReactNode } from "react";

import { CONNECT_WALLET_KEYS, ConnectWalletMount } from "@/components/connect-wallet-loader";
import { ResponsiveOverlay } from "@/components/overlays/responsive-overlay";
import { Surface } from "@/components/surface/surface";
import { Button } from "@/components/ui/button";
import { useAdjustLeverageMutation } from "../hooks/use-adjust-leverage-mutation";
import { useMarginModeMutation } from "../hooks/use-margin-mode-mutation";
import { AdjustLeveragePanel } from "./adjust-leverage-panel";
import { MarginModeOptions } from "./margin-mode-options";
import { useOrderFormState } from "./order-form-state";

export type OrderFormControllerValue = ReturnType<typeof useOrderFormState>;

const OrderFormControllerContext = createContext<OrderFormControllerValue | null>(null);

interface OrderFormControllerProviderProps {
  symbol: string;
  assetIndex: number;
  markPrice?: number;
  children?: ReactNode;
}

const sameStateFields = (a: OrderFormControllerValue, b: OrderFormControllerValue): boolean => {
  const previous: Record<string, unknown> = { ...a };
  const next: Record<string, unknown> = { ...b };
  const keys = Object.keys(previous);
  if (keys.length !== Object.keys(next).length) return false;
  return keys.every(
    (key) => typeof previous[key] === "function" || Object.is(previous[key], next[key]),
  );
};

/**
 * Keeps the controller identity while every value field is unchanged; reusing the previous
 * actions is safe because their closures read the same values.
 */
function useStableOrderFormValue(form: OrderFormControllerValue): OrderFormControllerValue {
  const [stable, setStable] = useState(form);
  const changed = !sameStateFields(stable, form);
  if (changed) setStable(form);
  return changed ? form : stable;
}

export function OrderFormControllerProvider({
  symbol,
  assetIndex,
  markPrice = 0,
  children,
}: OrderFormControllerProviderProps) {
  const form = useOrderFormState({ symbol, markPrice });
  const value = useStableOrderFormValue(form);

  return (
    <OrderFormControllerContext.Provider value={value}>
      <OrderFormRiskEditors symbol={symbol} assetIndex={assetIndex} />
      <ConnectWalletMount mountKey={CONNECT_WALLET_KEYS.tradeOrderForm} />
      {children}
    </OrderFormControllerContext.Provider>
  );
}

export function useOrderFormController(): OrderFormControllerValue {
  const controller = useContext(OrderFormControllerContext);
  if (controller === null) {
    throw new Error("useOrderFormController must be used inside OrderFormControllerProvider");
  }
  return controller;
}

/** A page that already owns the controller lets the desktop card reuse it instead of nesting a second one. */
export function useOptionalOrderFormController(): OrderFormControllerValue | null {
  return useContext(OrderFormControllerContext);
}

interface OrderFormRiskEditorsProps {
  symbol: string;
  assetIndex: number;
}

const OrderFormRiskEditors = memo(function OrderFormRiskEditors({
  symbol,
  assetIndex,
}: OrderFormRiskEditorsProps) {
  const {
    adjustLeverageOpen,
    setAdjustLeverageOpen,
    marginModeOpen,
    setMarginModeOpen,
    currentAssetPosition,
    currentLeverageFromChain,
    currentMarginTypeFromChain,
    maxLeverage,
    setOverrideLeverage,
    setOverrideMarginMode,
  } = useOrderFormController();

  return (
    <>
      <LeverageEditor
        symbol={symbol}
        assetIndex={assetIndex}
        open={adjustLeverageOpen}
        onOpenChange={setAdjustLeverageOpen}
        currentLeverage={currentLeverageFromChain}
        maxLeverage={maxLeverage}
        isCross={currentMarginTypeFromChain === "cross"}
        hasPosition={currentAssetPosition !== undefined}
        onConfirm={setOverrideLeverage}
      />
      <MarginModeEditor
        symbol={symbol}
        assetIndex={assetIndex}
        open={marginModeOpen}
        onOpenChange={setMarginModeOpen}
        currentMode={currentMarginTypeFromChain}
        currentLeverage={currentLeverageFromChain}
        onConfirm={setOverrideMarginMode}
      />
    </>
  );
});

interface LeverageEditorProps {
  symbol: string;
  assetIndex: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentLeverage: number;
  maxLeverage: number;
  isCross: boolean;
  hasPosition: boolean;
  onConfirm: (leverage: number) => void;
}

function LeverageEditor({
  symbol,
  assetIndex,
  open,
  onOpenChange,
  currentLeverage,
  maxLeverage,
  isCross,
  hasPosition,
  onConfirm,
}: LeverageEditorProps) {
  const [leverage, setLeverage] = useState(currentLeverage);
  const unchanged = leverage === currentLeverage;

  const [prevCurrentLeverage, setPrevCurrentLeverage] = useState(currentLeverage);
  if (prevCurrentLeverage !== currentLeverage) {
    setPrevCurrentLeverage(currentLeverage);
    setLeverage(currentLeverage);
  }

  const { isPending, confirm } = useAdjustLeverageMutation({
    symbol,
    assetIndex,
    isCross,
    leverage,
    onConfirm,
    onOpenChange,
  });

  if (!open) return null;

  return (
    <ResponsiveOverlay
      overlayRole="form"
      open={open}
      onOpenChange={onOpenChange}
      title="Adjust Leverage"
    >
      <div className="flex flex-col gap-stack">
        <p className="type-body text-muted-foreground">
          <span className="font-medium text-foreground">{symbol}</span>
          {" · "}
          {isCross ? "Cross" : "Isolated"}
          {" · "}
          {unchanged ? `currently ${currentLeverage}x` : `${currentLeverage}x → ${leverage}x`}
        </p>
        <AdjustLeveragePanel
          leverage={leverage}
          maxLeverage={maxLeverage}
          isDecreasingLeverage={hasPosition && leverage < currentLeverage}
          onSliderCommit={(value) => {
            setLeverage(typeof value === "number" ? value : (value[0] ?? 1));
          }}
          onInputChange={(event) => {
            const next = Number(event.target.value);
            if (!Number.isNaN(next) && next >= 1 && next <= maxLeverage) setLeverage(next);
          }}
        />
        <Button
          variant="cta"
          size="md"
          onClick={confirm}
          disabled={isPending || unchanged}
          className="w-full"
        >
          {isPending ? `Setting ${leverage}×...` : `Set ${leverage}× leverage`}
        </Button>
      </div>
    </ResponsiveOverlay>
  );
}

interface MarginModeEditorProps {
  symbol: string;
  assetIndex: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentMode: "cross" | "isolated";
  currentLeverage: number;
  onConfirm: (mode: "cross" | "isolated") => void;
}

function MarginModeEditor({
  symbol,
  assetIndex,
  open,
  onOpenChange,
  currentMode,
  currentLeverage,
  onConfirm,
}: MarginModeEditorProps) {
  const [mode, setMode] = useState(currentMode);

  const { isPending, confirm } = useMarginModeMutation({
    symbol,
    assetIndex,
    leverage: currentLeverage,
    mode,
    onConfirm,
    onOpenChange,
  });

  if (!open) return null;

  return (
    <ResponsiveOverlay overlayRole="form" open onOpenChange={onOpenChange} title="Margin Mode">
      <div className="flex flex-col gap-stack">
        <p className="type-body text-muted-foreground">
          Choose how margin is shared across your positions.
        </p>
        <MarginModeOptions mode={mode} onModeChange={setMode} />
        <Surface
          surfaceRole="well"
          radius="control"
          className="flex items-center justify-between px-3 py-2"
        >
          <span className="type-data text-muted-foreground">Leverage for {symbol}</span>
          <span className="type-data tabular-nums text-foreground">{currentLeverage}x</span>
        </Surface>
        <Button variant="cta" size="md" onClick={confirm} disabled={isPending} className="w-full">
          {isPending ? `Setting ${mode}...` : mode === "isolated" ? "Set isolated" : "Set cross"}
        </Button>
      </div>
    </ResponsiveOverlay>
  );
}
