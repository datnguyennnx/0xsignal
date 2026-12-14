import { Check, ChevronRight } from "lucide-react";
import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { cn } from "cn";

import { MobilePageFrame } from "@/components/mobile/mobile-page-frame";
import { Segmented } from "@/components/ui/segmented";
import { Slider } from "@/components/ui/slider";

import {
  RESET_ALL_SETTINGS,
  SETTINGS_ALL_SCREENS,
  SETTINGS_SCREENS,
  screenValue,
  type SettingsAction,
  type SettingsChoiceItem,
  type SettingsLinkItem,
  type SettingsScreen,
  type SettingsScreenId,
  type SettingsSnapshot,
} from "@/features/settings/settings-schema";
import { useMobileChrome } from "@/layouts/mobile/mobile-shell";
import { DEFAULT_APPEARANCE } from "@/lib/appearance";
import { animateRoute } from "@/lib/motion/route-motion";

import { ConfirmSheet } from "./mobile-settings-sheet";
import { MobileSliderRow } from "./mobile-settings-slider";
import { ThemeSelector } from "./theme-selector";
import { useSettingsSnapshot } from "./use-settings-snapshot";

const CARD_CLASS = "overflow-hidden rounded-[0.75rem] bg-(--surface-base) ring-1 ring-border/30";
const SECTION_CLASS = "flex flex-col gap-2";
const ROW_CLASS =
  "focus-ring motion-row select-none flex min-h-[3.25rem] w-full items-center justify-between gap-3 px-[1rem] text-left text-[0.9375rem] font-normal text-foreground hover:bg-(--control-hover-bg) active:bg-(--control-hover-bg)";
const INLINE_ROW_CLASS =
  "flex min-h-[3.25rem] flex-col justify-center gap-2 px-[1rem] py-[0.75rem]";
const ROW_LABEL_CLASS = "text-[1.0625rem] leading-[1.375rem] font-normal text-foreground";
const INLINE_VALUE_CLASS = "text-[1.0625rem] leading-[1.375rem] text-muted-foreground";
const OPTION_ROW_CLASS =
  "relative flex min-h-[3.25rem] w-full cursor-pointer items-center justify-between gap-3 px-1 py-[0.5rem] text-left text-[1.0625rem] leading-[1.375rem] text-foreground select-none transition-colors duration-150 ease-out hover:bg-(--state-hover-fill) active:bg-(--menu-pressed-fill) motion-reduce:transition-none focus-has";
const OPTION_SELECTED_CLASS = "bg-(--selected-fill) font-semibold hover:bg-(--selected-fill)";
const OPTION_SEPARATOR_CLASS = "ms-1 h-px bg-border/40";
const TICK_CLASS = "text-[0.8125rem] leading-[1.125rem] text-muted-foreground";
const VALUE_CLASS = "text-[0.8125rem] tabular-nums text-muted-foreground";
const TITLE_CLASS =
  "text-[1.375rem] leading-(--line-height-title-lg) font-semibold tracking-(--tracking-title) text-balance";
const RESET_CLASS =
  "focus-ring motion-row select-none flex min-h-[3.25rem] w-full items-center rounded-[0.75rem] px-[1rem] text-left text-[1.0625rem] leading-[1.375rem] text-semantic-danger-text hover:bg-(--control-hover-bg) active:bg-(--control-hover-bg)";
const FOOTER_CLASS = "px-[1rem] text-[0.8125rem] leading-[1.125rem] text-muted-foreground";

const MARKET_SWATCH_CLASS: Record<string, readonly [string, string]> = {
  default: ["bg-(--market-up)", "bg-(--market-down)"],
  swapped: ["bg-(--market-down)", "bg-(--market-up)"],
  colorblind: ["bg-(--market-cb-up)", "bg-(--market-cb-down)"],
};

/* Fill depth steps with each preset's alpha: 0.12, 0.32, 0.4, 0.5, then the solid 0.62. */
const MATERIAL_SAMPLE_FILL: Record<string, string> = {
  clear: "bg-(--material-thin-fill)",
  liquid: "bg-(--material-pill-fill)",
  frosted: "bg-(--material-regular-fill)",
  satin: "bg-(--material-thick-fill)",
  smoked: "bg-(--material-opaque-fill)",
};

/* A separator starts at the label's leading edge and runs out to the card's trailing edge. */
function Separator() {
  return (
    <span
      aria-hidden="true"
      data-slot="mobile-settings-separator"
      className="ms-[1rem] block h-px bg-border/60"
    />
  );
}

function ResetRow({
  action,
  onActivate,
}: {
  readonly action: SettingsAction;
  readonly onActivate?: () => void;
}) {
  return (
    <button
      type="button"
      data-slot="mobile-settings-reset"
      data-action={action.id}
      className={RESET_CLASS}
      onClick={onActivate ?? action.run}
    >
      {action.label}
    </button>
  );
}

function LinkRow({
  item,
  onOpen,
}: {
  readonly item: SettingsLinkItem;
  readonly onOpen: () => void;
}) {
  return (
    <button
      type="button"
      data-slot="mobile-settings-row"
      data-row={item.id}
      data-screen={item.target}
      className={ROW_CLASS}
      onClick={onOpen}
    >
      <span className="min-w-0 truncate">{item.label}</span>
      <span className="flex shrink-0 items-center gap-1 text-muted-foreground">
        <span data-slot="mobile-settings-value" className={VALUE_CLASS}>
          {item.detail}
        </span>
        <ChevronRight aria-hidden="true" className="size-4" />
      </span>
    </button>
  );
}

interface InlineChoiceProps {
  readonly item: SettingsChoiceItem;
  readonly snapshot: SettingsSnapshot;
}

/* Text size is four stops in the screen it resizes, so a segmented control would overflow at
   the largest stops; a four-stop slider keeps one tap and one row. */
function ScaleStopRow({ item, snapshot }: InlineChoiceProps) {
  const value = snapshot[item.field];
  const found = item.options.findIndex((option) => option.value === value);
  const index = found === -1 ? 0 : found;
  const current = item.options[index] ?? item.options[0];
  if (current === undefined) return null;

  return (
    <div
      data-slot="mobile-settings-row"
      data-row={item.id}
      data-inline="scale"
      className={INLINE_ROW_CLASS}
    >
      <div className="flex items-baseline justify-between gap-3">
        <span data-slot="mobile-settings-label" className={ROW_LABEL_CLASS}>
          {item.label}
        </span>
        <span aria-hidden="true" data-slot="mobile-settings-value" className={INLINE_VALUE_CLASS}>
          {current.label}
        </span>
      </div>
      <Slider
        aria-label={item.label}
        aria-valuetext={current.label}
        min={0}
        max={item.options.length - 1}
        step={1}
        value={index}
        onValueChange={(next) => {
          const nextIndex = typeof next === "number" ? next : (next[0] ?? index);
          const option = item.options[nextIndex];
          if (option === undefined || nextIndex === index) return;
          item.apply(option.value);
        }}
      />
      <div aria-hidden="true" className="flex justify-between gap-2">
        {item.options.map((option) => (
          <span
            key={option.value}
            data-slot="mobile-settings-tick"
            className={cn(TICK_CLASS, option.value === value && "text-foreground")}
          >
            {option.label}
          </span>
        ))}
      </div>
    </div>
  );
}

function SegmentedChoiceRow({ item, snapshot }: InlineChoiceProps) {
  return (
    <div
      data-slot="mobile-settings-row"
      data-row={item.id}
      data-inline="segmented"
      className={INLINE_ROW_CLASS}
    >
      <span data-slot="mobile-settings-label" className={ROW_LABEL_CLASS}>
        {item.label}
      </span>
      <Segmented
        aria-label={item.label}
        sizing="fill"
        value={snapshot[item.field]}
        options={item.options}
        onValueChange={(next) => {
          item.apply(next);
        }}
      />
    </div>
  );
}

function MarketSwatch({ value }: { readonly value: string }) {
  const [gain, loss] = MARKET_SWATCH_CLASS[value] ?? MARKET_SWATCH_CLASS.default ?? ["", ""];
  return (
    <span
      aria-hidden="true"
      data-slot="mobile-settings-swatch"
      className="flex shrink-0 items-center gap-1"
    >
      <span className={cn("size-2 rounded-full", gain)} />
      <span className={cn("size-2 rounded-full", loss)} />
    </span>
  );
}

/* A static paint, never a live backdrop-filter: content cannot refract its own backdrop. The
   inset plate is the backdrop the translucent fill needs to read in either theme. */
function MaterialSwatch({ preset }: { readonly preset: string }) {
  const fill = MATERIAL_SAMPLE_FILL[preset] ?? MATERIAL_SAMPLE_FILL.clear ?? "";
  return (
    <span
      aria-hidden="true"
      data-slot="mobile-settings-swatch"
      data-material-sample={preset}
      className="relative h-[1.25rem] w-[1.75rem] shrink-0 overflow-hidden rounded-[0.25rem] bg-(--surface-inset) ring-1 ring-border/40"
    >
      <span className={cn("absolute inset-0", fill)} />
      <span className="absolute inset-x-0 top-0 h-px bg-(--material-rim-top)" />
    </span>
  );
}

function OptionSwatch({ field, value }: { readonly field: string; readonly value: string }) {
  if (field === "marketColors") return <MarketSwatch value={value} />;
  if (field === "materialPreset") return <MaterialSwatch preset={value} />;
  return null;
}

function RadioChoiceRows({ item, snapshot }: InlineChoiceProps) {
  const name = useId();
  const labelId = `${name}-label`;
  const value = snapshot[item.field];

  return (
    <div
      data-slot="mobile-settings-row"
      data-row={item.id}
      data-inline="radio"
      className={INLINE_ROW_CLASS}
    >
      <span id={labelId} data-slot="mobile-settings-label" className={ROW_LABEL_CLASS}>
        {item.label}
      </span>
      <div role="radiogroup" aria-labelledby={labelId} className="flex flex-col">
        {item.options.map((option, index) => {
          const checked = option.value === value;
          return (
            <Fragment key={option.value}>
              {index > 0 ? (
                <span
                  aria-hidden="true"
                  data-slot="mobile-settings-option-separator"
                  className={OPTION_SEPARATOR_CLASS}
                />
              ) : null}
              <label
                data-slot="mobile-settings-option"
                data-selected={checked ? "true" : undefined}
                className={cn(OPTION_ROW_CLASS, checked && OPTION_SELECTED_CLASS)}
              >
                <input
                  type="radio"
                  name={name}
                  value={option.value}
                  checked={checked}
                  onChange={() => {
                    item.apply(option.value);
                  }}
                  className="sr-only"
                />
                <span className="flex min-w-0 items-center gap-2">
                  <OptionSwatch field={item.field} value={option.value} />
                  <span data-slot="mobile-settings-option-label" className="min-w-0">
                    {option.label}
                  </span>
                </span>
                {checked ? (
                  <Check
                    aria-hidden="true"
                    data-slot="mobile-settings-check"
                    className="size-4 shrink-0 text-(--accent-ink)"
                  />
                ) : null}
              </label>
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}

function InlineChoiceRow({ item, snapshot }: InlineChoiceProps) {
  if (item.field === "uiScale") return <ScaleStopRow item={item} snapshot={snapshot} />;
  if (item.field === "marketColors" || item.field === "materialPreset") {
    return <RadioChoiceRows item={item} snapshot={snapshot} />;
  }
  return <SegmentedChoiceRow item={item} snapshot={snapshot} />;
}

interface ScreenViewProps {
  readonly screen: SettingsScreen;
  readonly snapshot: SettingsSnapshot;
  readonly onBack: () => void;
  readonly onOpenScreen: (screen: SettingsScreenId) => void;
}

function ScreenView({ screen, snapshot, onBack, onOpenScreen }: ScreenViewProps) {
  const [confirmingReset, setConfirmingReset] = useState(false);
  const parent = screen.parent;
  const reset = screen.group.reset;
  const displayIsPristine =
    snapshot.density === DEFAULT_APPEARANCE.density &&
    snapshot.uiScale === DEFAULT_APPEARANCE.uiScale &&
    snapshot.radius === DEFAULT_APPEARANCE.radius &&
    snapshot.marketColors === DEFAULT_APPEARANCE.marketColors;
  const showReset = screen.id !== "display" || !displayIsPristine;

  const goBack = (): void => {
    if (parent === undefined) {
      onBack();
      return;
    }
    onOpenScreen(parent);
  };

  return (
    <MobilePageFrame embedded title={screen.label} onBack={goBack} backLabel="Back to settings">
      <div
        data-slot="mobile-settings-screen"
        data-screen={screen.id}
        className="flex flex-col gap-3"
      >
        <section data-slot="mobile-settings-group" className={SECTION_CLASS}>
          <div className={CARD_CLASS}>
            {screen.group.items.map((item, index) => (
              <div key={item.id}>
                {index > 0 ? <Separator /> : null}
                {item.type === "slider" ? (
                  <MobileSliderRow item={item} />
                ) : item.type === "link" ? (
                  <LinkRow
                    item={item}
                    onOpen={() => {
                      onOpenScreen(item.target);
                    }}
                  />
                ) : (
                  <InlineChoiceRow item={item} snapshot={snapshot} />
                )}
              </div>
            ))}
          </div>
          <p data-slot="mobile-settings-footer" className={FOOTER_CLASS}>
            {screen.group.footer}
          </p>
        </section>
        {showReset ? (
          <ResetRow
            action={reset}
            {...(screen.id === "display"
              ? {
                  onActivate: () => {
                    setConfirmingReset(true);
                  },
                }
              : {})}
          />
        ) : null}
        {confirmingReset ? (
          <ConfirmSheet
            title="Reset display?"
            message="Spacing, text size, corners and market colors return to their defaults."
            confirmLabel="Reset display"
            onConfirm={() => {
              reset.run();
              setConfirmingReset(false);
            }}
            onClose={() => {
              setConfirmingReset(false);
            }}
          />
        ) : null}
      </div>
    </MobilePageFrame>
  );
}

interface RootScreenProps {
  readonly snapshot: SettingsSnapshot;
  readonly onOpenScreen: (screen: SettingsScreenId) => void;
}

function RootScreen({ snapshot, onOpenScreen }: RootScreenProps) {
  const [confirming, setConfirming] = useState(false);

  return (
    <div data-slot="mobile-settings-root" className="flex flex-col gap-3">
      <h1 className={TITLE_CLASS}>Settings</h1>
      <ThemeSelector />
      <ul aria-label="Settings screens" className={CARD_CLASS}>
        {SETTINGS_SCREENS.map((screen, index) => (
          <li key={screen.id}>
            {index > 0 ? <Separator /> : null}
            <button
              type="button"
              data-slot="mobile-settings-row"
              data-screen={screen.id}
              className={ROW_CLASS}
              onClick={() => {
                onOpenScreen(screen.id);
              }}
            >
              <span className="min-w-0 truncate">{screen.label}</span>
              <span className="flex shrink-0 items-center gap-1 text-muted-foreground">
                <span data-slot="mobile-settings-value" className={VALUE_CLASS}>
                  {screenValue(screen, snapshot)}
                </span>
                <ChevronRight aria-hidden="true" className="size-4" />
              </span>
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        data-slot="mobile-settings-reset-all"
        className={RESET_CLASS}
        onClick={() => {
          setConfirming(true);
        }}
      >
        {RESET_ALL_SETTINGS.label}
      </button>
      {confirming ? (
        <ConfirmSheet
          title="Reset all settings?"
          message="Theme, layout, display, material and lighting return to their defaults."
          confirmLabel="Reset everything"
          onConfirm={() => {
            RESET_ALL_SETTINGS.run();
            setConfirming(false);
          }}
          onClose={() => {
            setConfirming(false);
          }}
        />
      ) : null}
    </div>
  );
}

/** How deep a screen sits in the settings stack; a depth step is the push/pop direction. */
function screenDepth(screen: SettingsScreenId | null): number {
  if (screen === null) return 0;
  const parent = screenParent(screen);
  return parent === null ? 1 : 1 + screenDepth(parent);
}

function screenParent(id: SettingsScreenId): SettingsScreenId | null {
  return SETTINGS_ALL_SCREENS.find((candidate) => candidate.id === id)?.parent ?? null;
}

interface MobileSettingsProps {
  readonly screen: SettingsScreenId | null;
  readonly onOpenScreen: (screen: SettingsScreenId) => void;
  readonly onCloseScreen: () => void;
}

export function MobileSettings({ screen, onOpenScreen, onCloseScreen }: MobileSettingsProps) {
  const snapshot = useSettingsSnapshot();
  const { setHidden } = useMobileChrome();
  const nodeRef = useRef<HTMLDivElement | null>(null);
  const activeScreen = SETTINGS_ALL_SCREENS.find((candidate) => candidate.id === screen) ?? null;
  const [initialDepth] = useState(() =>
    screenDepth(activeScreen === null ? null : activeScreen.id),
  );
  const depthRef = useRef(initialDepth);
  const pushed = activeScreen !== null;

  useEffect(() => {
    setHidden(pushed);
    return () => {
      setHidden(false);
    };
  }, [pushed, setHidden]);

  useLayoutEffect(() => {
    const depth = screenDepth(activeScreen === null ? null : activeScreen.id);
    const previous = depthRef.current;
    depthRef.current = depth;
    if (depth === previous) return;
    animateRoute(nodeRef.current, depth > previous ? "push" : "pop");
  }, [activeScreen]);

  return (
    <div
      ref={nodeRef}
      data-slot="mobile-settings"
      className={
        pushed
          ? "flex w-full min-w-0 flex-col pt-2"
          : "flex w-full min-w-0 flex-col pt-2 pb-(--float-inset)"
      }
    >
      {activeScreen === null ? (
        <RootScreen snapshot={snapshot} onOpenScreen={onOpenScreen} />
      ) : (
        <ScreenView
          screen={activeScreen}
          snapshot={snapshot}
          onBack={onCloseScreen}
          onOpenScreen={onOpenScreen}
        />
      )}
    </div>
  );
}
