import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
} from "react";
import { Check, ChevronDown } from "lucide-react";

import { surfaceAttrs } from "@/components/surface/surface-attrs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MobileSelect } from "@/components/ui/native-select";
import { Slider } from "@/components/ui/slider";
import { Toggle } from "@/components/ui/toggle";
import { formatAxis, formatCompactUsd } from "@/core/utils/formatters";
import { QUOTE_ASSET } from "@/core/utils/hyperliquid";
import { MARGIN_BUFFER } from "@/features/trade/utils/trade-math";

type OrderSide = "buy" | "sell";
type OrderType = "market" | "limit";

const SIZE_STOPS = [0, 25, 50, 75, 100] as const;

interface MobileFieldChangeHandlers {
  readonly setSize?: (size: string) => void;
  readonly setPrice?: (price: string) => void;
  readonly setPriceInvalid?: (invalid: boolean) => void;
  readonly handleTpPriceChange?: (value: string) => void;
  readonly handleTpPercentChange?: (value: string) => void;
  readonly handleSlPriceChange?: (value: string) => void;
  readonly handleSlPercentChange?: (value: string) => void;
}

/** Zero-layout hosts leave React's change events unheard; forward the value to the same setters. */
export function useMobileFieldHost(
  handlers: MobileFieldChangeHandlers,
): RefObject<HTMLDivElement | null> {
  const ref = useRef<HTMLDivElement>(null);
  const handlersRef = useRef(handlers);

  useEffect(() => {
    handlersRef.current = handlers;
  }, [handlers]);

  useEffect(() => {
    const root = ref.current;
    if (root === null) return () => {};
    const onChange = (event: Event): void => {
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
        handlersRef.current.setSize?.(target.value);
      } else if (label === "Price") {
        handlersRef.current.setPrice?.(target.value);
        handlersRef.current.setPriceInvalid?.(false);
      } else if (label === "Take profit price") {
        handlersRef.current.handleTpPriceChange?.(target.value);
      } else if (label === "Take profit gain percent") {
        handlersRef.current.handleTpPercentChange?.(target.value);
      } else if (label === "Stop loss price") {
        handlersRef.current.handleSlPriceChange?.(target.value);
      } else if (label === "Stop loss percent") {
        handlersRef.current.handleSlPercentChange?.(target.value);
      }
    };
    root.addEventListener("change", onChange);
    return () => {
      root.removeEventListener("change", onChange);
    };
  }, [ref]);

  return ref;
}

interface SideToggleProps {
  readonly side: OrderSide;
  readonly onSideChange: (side: OrderSide) => void;
}

export function MobileSideToggle({ side, onSideChange }: SideToggleProps) {
  return (
    <fieldset
      aria-label="Order side"
      className="grid w-full min-w-0 grid-cols-2 gap-0.5 rounded-full bg-(--option-card-bg) p-[1px]"
    >
      <Toggle
        pressed={side === "buy"}
        onPressedChange={() => {
          onSideChange("buy");
        }}
        surfaceRole="none"
        className="relative z-10 hit-area h-[36px] cursor-pointer rounded-full text-[length:var(--text-data)] font-semibold text-muted-foreground uppercase tracking-(--tracking-label) transition-[background-color,color,box-shadow] duration-(--dur-fast) ease-standard aria-pressed:bg-(--selected-fill) aria-pressed:text-gain aria-pressed:shadow-(--selected-shadow) [--focus-color:var(--gain)]"
      >
        Buy
      </Toggle>
      <Toggle
        pressed={side === "sell"}
        onPressedChange={() => {
          onSideChange("sell");
        }}
        surfaceRole="none"
        className="relative z-10 hit-area h-[36px] cursor-pointer rounded-full text-[length:var(--text-data)] font-semibold text-muted-foreground uppercase tracking-(--tracking-label) transition-[background-color,color,box-shadow] duration-(--dur-fast) ease-standard aria-pressed:bg-(--selected-fill) aria-pressed:text-destructive aria-pressed:shadow-(--selected-shadow) [--focus-color:var(--destructive)]"
      >
        Sell
      </Toggle>
    </fieldset>
  );
}

interface OrderTypeSelectProps {
  readonly orderType: OrderType;
  readonly onOrderTypeChange: (orderType: OrderType) => void;
  readonly disabled?: boolean;
}

const ORDER_TYPE_OPTIONS: readonly { value: OrderType; label: string }[] = [
  { value: "market", label: "Market" },
  { value: "limit", label: "Limit" },
];

const ORDER_TYPE_LABEL: Record<OrderType, string> = { market: "Market", limit: "Limit" };

export const MOBILE_CHIP_CLASS =
  "hit-area focus-ring motion-control press select-none inline-flex h-(--ctl-lg) min-w-0 shrink-0 items-center justify-center gap-1 rounded-md bg-(--option-card-bg) px-2.5 text-[length:var(--text-data)] font-semibold tabular-nums text-foreground";

/** Content paint: a popover inside the order card must not open a second glass surface. */
const LISTBOX_SURFACE = surfaceAttrs({ role: "control" });

const ORDER_TYPE_ROW_CLASS =
  "hit-area focus-ring flex h-(--ctl-md) w-full items-center justify-between rounded-sm px-2 text-left text-[length:var(--text-data)] font-medium text-foreground aria-selected:bg-(--selected-fill)";

export function MobileOrderTypeSelect({
  orderType,
  onOrderTypeChange,
  disabled = false,
}: OrderTypeSelectProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listboxRef = useRef<HTMLDivElement>(null);
  const expanded = open && !disabled;
  if (disabled && open) setOpen(false);

  const close = (restoreFocus: boolean): void => {
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus({ preventScroll: true });
  };

  const choose = (next: OrderType): void => {
    onOrderTypeChange(next);
    close(true);
  };

  useEffect(() => {
    if (!expanded) return;
    const list = listboxRef.current;
    const current = list?.querySelector<HTMLElement>('[role="option"][aria-selected="true"]');
    (current ?? list)?.focus({ preventScroll: true });
  }, [expanded]);

  const onTriggerKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>): void => {
    if (event.key === "Escape") {
      close(false);
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
    }
  };

  const onListKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    const options = Array.from(
      listboxRef.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? [],
    );
    const index = options.findIndex((option) => option === document.activeElement);
    const focusAt = (next: number): void => {
      options[next]?.focus({ preventScroll: true });
    };

    switch (event.key) {
      case "ArrowDown":
        focusAt(index < 0 ? 0 : Math.min(index + 1, options.length - 1));
        break;
      case "ArrowUp":
        focusAt(index < 0 ? 0 : Math.max(index - 1, 0));
        break;
      case "Home":
        focusAt(0);
        break;
      case "End":
        focusAt(options.length - 1);
        break;
      case "Escape":
        event.stopPropagation();
        close(true);
        break;
      case "Enter":
      case " ":
        options[index]?.click();
        break;
      case "Tab":
        close(false);
        return;
      default:
        return;
    }
    event.preventDefault();
  };

  return (
    <div className="relative flex min-w-0 shrink-0 flex-col items-start">
      <button
        ref={triggerRef}
        type="button"
        aria-label="Order type"
        aria-haspopup="listbox"
        aria-expanded={expanded}
        disabled={disabled}
        onClick={() => {
          setOpen((current) => !current);
        }}
        onKeyDown={onTriggerKeyDown}
        className={`${MOBILE_CHIP_CLASS} disabled:opacity-(--state-disabled-opacity)`}
      >
        {ORDER_TYPE_LABEL[orderType]}
        <ChevronDown aria-hidden="true" className="size-icon-sm shrink-0 text-muted-foreground" />
      </button>
      {expanded && (
        <div
          {...LISTBOX_SURFACE}
          // eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- chip-triggered popover listbox; a native select cannot host this surface
          role="listbox"
          aria-label="Order type"
          ref={listboxRef}
          tabIndex={-1}
          onKeyDown={onListKeyDown}
          className="absolute left-0 top-full z-(--z-popover) mt-1 flex w-max min-w-full flex-col gap-0.5 rounded-control p-1"
        >
          {ORDER_TYPE_OPTIONS.map((option) => {
            const selected = option.value === orderType;
            return (
              <button
                key={option.value}
                type="button"
                // eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- options are buttons here; <option> only exists inside <select>
                role="option"
                aria-selected={selected}
                onClick={() => {
                  choose(option.value);
                }}
                className={ORDER_TYPE_ROW_CLASS}
              >
                {option.label}
                {selected && <Check aria-hidden="true" className="size-icon-sm text-gain" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface PriceFieldProps {
  readonly orderType: OrderType;
  readonly price: string;
  readonly onPriceChange: (price: string) => void;
  readonly invalid?: boolean;
}

export function MobilePriceField({
  orderType,
  price,
  onPriceChange,
  invalid = false,
}: PriceFieldProps) {
  const market = orderType === "market";
  return (
    <div className="flex min-w-0 flex-1 items-center">
      <Input
        bare
        aria-label="Price"
        type={market ? "text" : "number"}
        inputMode="decimal"
        disabled={market}
        value={market ? "" : price}
        onChange={(event) => {
          onPriceChange(event.target.value);
        }}
        placeholder={market ? "Market price" : "0.00"}
        className={`h-[32px] w-full min-w-0 px-1.5 tabular-nums disabled:opacity-100 disabled:text-muted-foreground ${
          market
            ? "text-[length:var(--text-title-lg)] leading-(--line-height-title-lg)"
            : "text-[length:var(--text-title)] leading-(--line-height-title)"
        }`}
        aria-invalid={invalid}
      />
    </div>
  );
}

interface SizeFieldProps {
  readonly size: string;
  readonly onSizeChange: (size: string) => void;
  readonly effectiveBalance: number;
  readonly effectiveLeverage: number;
  readonly safeSizeAsset: string;
  readonly sizeAssetOptions: readonly { value: string; label: string }[];
  readonly onSizeAssetChange: (asset: string) => void;
}

// Derived from size so it cannot go stale when leverage or balance changes.
function deriveSliderPercent(size: string, maxNotional: number): number {
  if (!(maxNotional > 0) || !(Number(size) > 0)) return 0;
  return Math.min(100, Math.round((Number(size) / maxNotional) * 100));
}

export function MobileSizeField({
  size,
  onSizeChange,
  effectiveBalance,
  effectiveLeverage,
  safeSizeAsset,
  sizeAssetOptions,
  onSizeAssetChange,
}: SizeFieldProps) {
  const sizeId = useId();
  const maxNotional = effectiveBalance * effectiveLeverage * MARGIN_BUFFER;
  const sliderPercent = deriveSliderPercent(size, maxNotional);
  const options =
    sizeAssetOptions.length > 0
      ? sizeAssetOptions
      : [{ value: safeSizeAsset, label: safeSizeAsset }];

  const applyPercent = (pct: number) => {
    if (effectiveBalance <= 0 || effectiveLeverage <= 0) {
      onSizeChange("0.00");
    } else {
      onSizeChange(((maxNotional * pct) / 100).toFixed(2));
    }
  };

  return (
    <>
      <div className="flex w-full min-w-0 flex-col gap-1">
        <Label
          htmlFor={sizeId}
          className="text-[length:var(--text-label)] font-normal uppercase tracking-(--tracking-label) text-muted-foreground"
        >
          Size ({safeSizeAsset})
        </Label>
        <div className="flex w-full min-w-0 items-center gap-1.5">
          <div className="flex min-w-0 flex-1 items-center">
            <Input
              bare
              id={sizeId}
              type="number"
              inputMode="decimal"
              value={size}
              onChange={(event) => {
                onSizeChange(event.target.value);
              }}
              placeholder="0.00"
              className="h-[32px] min-w-0 px-1.5 text-[length:var(--text-title-lg)] leading-(--line-height-title-lg) tabular-nums"
            />
          </div>
          <MobileSelect
            label="Size asset"
            value={safeSizeAsset}
            options={options}
            onChange={onSizeAssetChange}
            className="h-[32px] w-[64px] px-1.5 text-[length:var(--text-data)]"
          />
        </div>
      </div>

      <div className="flex w-full min-w-0 flex-col gap-1">
        <Slider
          value={[sliderPercent]}
          onValueChange={(value) => {
            applyPercent(typeof value === "number" ? value : (value[0] ?? 0));
          }}
          min={0}
          max={100}
          step={25}
          aria-label="Order size"
          title="Order size"
        />
        <div
          aria-hidden="true"
          className="flex w-full justify-between text-[length:var(--text-label)] tabular-nums text-muted-foreground"
        >
          {SIZE_STOPS.map((pct) => (
            <span key={pct}>{pct}</span>
          ))}
        </div>
      </div>
    </>
  );
}

interface CostRowsProps {
  readonly balance: number;
  readonly sizeAsset: string;
}

export function MobileCostRows({ balance, sizeAsset }: CostRowsProps) {
  return (
    <div className="flex w-full min-w-0 flex-col gap-1">
      <div className="flex min-w-0 items-baseline justify-between gap-inline">
        <span className="shrink-0 text-[length:var(--text-label)] text-muted-foreground">
          Available
        </span>
        <span className="min-w-0 whitespace-nowrap text-right text-[length:var(--text-title)] font-medium tabular-nums text-foreground">
          {sizeAsset === QUOTE_ASSET
            ? formatCompactUsd(balance)
            : `${formatAxis(balance)} ${sizeAsset}`}
        </span>
      </div>
      <div className="flex min-w-0 items-baseline justify-between gap-inline">
        <span className="shrink-0 text-[length:var(--text-label)] text-muted-foreground">
          Est. fee
        </span>
        <span className="whitespace-nowrap text-[length:var(--text-title)] font-medium tabular-nums text-muted-foreground">
          —
        </span>
      </div>
    </div>
  );
}

export function MobileSigningNotice({ disabled }: { readonly disabled: boolean }) {
  if (!disabled) return null;
  return (
    <p className="shrink-0 py-0.5 type-label text-muted-foreground">
      Read-only view — trading is disabled while inspecting another account.
    </p>
  );
}
