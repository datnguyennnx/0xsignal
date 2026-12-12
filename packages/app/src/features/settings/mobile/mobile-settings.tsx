import { ChevronRight, ChevronsUpDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { MobilePageFrame } from "@/components/mobile/mobile-page-frame";

import {
  RESET_ALL_SETTINGS,
  SETTINGS_ALL_SCREENS,
  SETTINGS_SCREENS,
  currentLabel,
  screenValue,
  type SettingsAction,
  type SettingsChoiceItem,
  type SettingsLinkItem,
  type SettingsScreen,
  type SettingsScreenId,
  type SettingsSnapshot,
} from "@/features/settings/settings-schema";
import { useMobileChrome } from "@/layouts/mobile/mobile-shell";

import { ChoiceSheet, ConfirmSheet } from "./mobile-settings-sheet";
import { MobileSliderRow } from "./mobile-settings-slider";
import { MobileThemeCards } from "./mobile-theme-cards";
import { useSettingsSnapshot } from "./use-settings-snapshot";

const CARD_CLASS = "overflow-hidden rounded-panel bg-(--surface-base) ring-1 ring-border/30";
const ROW_CLASS =
  "focus-ring motion-row flex min-h-[3.25rem] w-full items-center justify-between gap-3 px-[1rem] text-left text-[0.9375rem] font-normal text-foreground hover:bg-(--control-hover-bg) active:bg-(--control-hover-bg)";
const VALUE_CLASS =
  "rounded-full bg-(--well-fill) px-2 py-0.5 text-[0.8125rem] tabular-nums text-muted-foreground";
const TITLE_CLASS =
  "text-[1.5rem] leading-(--line-height-title-lg) font-semibold tracking-(--tracking-title) text-balance";
const RESET_CLASS =
  "focus-ring motion-row flex min-h-[3.25rem] w-full items-center rounded-control px-[1rem] text-left text-[0.9375rem] text-destructive hover:bg-(--control-hover-bg) active:bg-(--control-hover-bg)";
const FOOTER_CLASS =
  "px-[1rem] py-[0.625rem] text-[0.8125rem] leading-(--line-height-body) text-muted-foreground";

function Separator() {
  return (
    <span
      aria-hidden="true"
      data-slot="mobile-settings-separator"
      className="mx-[1rem] block h-px bg-border/60"
    />
  );
}

function ActionRow({ action }: { readonly action: SettingsAction }) {
  return (
    <button
      type="button"
      data-slot="mobile-settings-reset"
      data-action={action.id}
      className={`${ROW_CLASS} text-destructive hover:text-destructive`}
      onClick={action.run}
    >
      {action.label}
    </button>
  );
}

interface ChoiceRowProps {
  readonly item: SettingsChoiceItem;
  readonly snapshot: SettingsSnapshot;
  readonly onOpen: () => void;
}

function ChoiceRow({ item, snapshot, onOpen }: ChoiceRowProps) {
  return (
    <button
      type="button"
      data-slot="mobile-settings-row"
      data-row={item.id}
      aria-haspopup="dialog"
      className={ROW_CLASS}
      onClick={onOpen}
    >
      <span className="min-w-0 truncate">{item.label}</span>
      <span className="flex shrink-0 items-center gap-1.5 text-muted-foreground">
        <span data-slot="mobile-settings-value" className={VALUE_CLASS}>
          {currentLabel(item, snapshot)}
        </span>
        <ChevronsUpDown aria-hidden="true" className="size-3.5" />
      </span>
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
      <span className="flex shrink-0 items-center gap-1.5 text-muted-foreground">
        <span data-slot="mobile-settings-value" className={VALUE_CLASS}>
          {item.detail}
        </span>
        <ChevronRight aria-hidden="true" className="size-4" />
      </span>
    </button>
  );
}

interface ScreenViewProps {
  readonly screen: SettingsScreen;
  readonly snapshot: SettingsSnapshot;
  readonly onBack: () => void;
  readonly onOpenScreen: (screen: SettingsScreenId) => void;
}

function ScreenView({ screen, snapshot, onBack, onOpenScreen }: ScreenViewProps) {
  const [picker, setPicker] = useState<SettingsChoiceItem | null>(null);
  const parent = screen.parent;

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
              ) : item.presentation === "cards" ? (
                <MobileThemeCards item={item} value={snapshot[item.field]} onChange={item.apply} />
              ) : (
                <ChoiceRow
                  item={item}
                  snapshot={snapshot}
                  onOpen={() => {
                    setPicker(item);
                  }}
                />
              )}
            </div>
          ))}
          <Separator />
          <p data-slot="mobile-settings-footer" className={FOOTER_CLASS}>
            {screen.group.footer}
          </p>
        </div>
        <div className={CARD_CLASS}>
          <ActionRow action={screen.group.reset} />
        </div>
        {picker === null ? null : (
          <ChoiceSheet
            item={picker}
            value={snapshot[picker.field]}
            onSelect={(value) => {
              picker.apply(value);
              setPicker(null);
            }}
            onClose={() => {
              setPicker(null);
            }}
          />
        )}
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

function animateScreen(node: HTMLDivElement | null, returning: boolean): void {
  if (node === null || typeof node.animate !== "function") return;
  const reduced =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced) {
    node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140, easing: "ease-out" });
    return;
  }
  const spring = getComputedStyle(node).getPropertyValue("--spring-fluid").trim();
  try {
    node.animate(
      [
        { opacity: 0.4, transform: `translateX(${returning ? "-1.5rem" : "2rem"})` },
        { opacity: 1, transform: "none" },
      ],
      { duration: 300, easing: spring === "" ? "cubic-bezier(0.32, 0.72, 0, 1)" : spring },
    );
  } catch {}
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
  const pushed = activeScreen !== null;

  useEffect(() => {
    setHidden(pushed);
    return () => {
      setHidden(false);
    };
  }, [pushed, setHidden]);

  useEffect(() => {
    animateScreen(nodeRef.current, activeScreen === null);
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
