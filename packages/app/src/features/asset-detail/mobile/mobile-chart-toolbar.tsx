import { memo, type ReactNode } from "react";
import type { ActiveIndicator, IndicatorConfig } from "@0xsignal/shared";
import {
  Bell,
  ChevronDown,
  Maximize2,
  Minimize2,
  RefreshCcw,
  RefreshCw,
  Settings2,
  type LucideIcon,
} from "lucide-react";
import { cn } from "cn";
import { MobileGlassIconButton } from "@/components/mobile/mobile-glass-icon-button";
import { NativeSelectOption } from "@/components/ui/native-select";
import { ALL_INTERVALS } from "@/features/chart/utils/constants";

export type MobileChartMode = "root" | "detail";

interface MobileChartToolbarProps {
  mode: MobileChartMode;
  interval: string;
  onIntervalChange: (interval: string) => void;
  alertCount: number;
  onOpenAlerts: () => void;
  activeIndicators: ActiveIndicator[];
  onAddIndicator?: (config: IndicatorConfig) => void;
  onRemoveIndicator?: (indicatorId: string) => void;
  onResetOverlays: () => void;
  onRefresh: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  volumeVisible: boolean;
  onToggleVolume: () => void;
  onOpenIndicators: () => void;
}

interface IntervalOption {
  value: string;
  label: string;
}

const DETAIL_INTERVAL_VALUES = new Set(["15m", "1h", "4h", "1d"]);
const DETAIL_INTERVAL_OPTIONS = ALL_INTERVALS.filter((option) =>
  DETAIL_INTERVAL_VALUES.has(option.value),
);
const MORE_INTERVAL_OPTIONS = ALL_INTERVALS.filter(
  (option) => !DETAIL_INTERVAL_VALUES.has(option.value),
);
const INTERVAL_LABELS = new Map<string, string>(
  ALL_INTERVALS.map((option) => [option.value, option.label]),
);

const CHIP_CLASS =
  "hit-area motion-control inline-flex h-[2.125rem] min-w-(--hit-min) shrink-0 items-center justify-center gap-0.5 rounded-none border-b px-1 type-control font-medium tabular-nums select-none";

function chipClass(active: boolean): string {
  return cn(
    CHIP_CLASS,
    active
      ? "border-foreground text-foreground"
      : "border-transparent text-muted-foreground hover:text-foreground",
  );
}

interface FlatIntervalSelectProps {
  ariaLabel: string;
  value: string;
  label: string;
  options: readonly IntervalOption[];
  placeholderLabel?: string | undefined;
  onChange: (interval: string) => void;
}

function FlatIntervalSelect({
  ariaLabel,
  value,
  label,
  options,
  placeholderLabel,
  onChange,
}: FlatIntervalSelectProps) {
  return (
    <div className="relative inline-flex h-[2.125rem] shrink-0 items-center">
      <select
        aria-label={ariaLabel}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        className="absolute inset-x-0 top-1/2 h-(--hit-min) min-h-[2.125rem] w-full -translate-y-1/2 cursor-pointer appearance-none bg-transparent text-transparent"
      >
        {placeholderLabel === undefined ? null : (
          <NativeSelectOption value="" disabled>
            {placeholderLabel}
          </NativeSelectOption>
        )}
        {options.map((option) => (
          <NativeSelectOption key={option.value} value={option.value}>
            {option.label}
          </NativeSelectOption>
        ))}
      </select>
      <span
        aria-hidden="true"
        className="pointer-events-none inline-flex h-[2.125rem] items-center gap-0.5 px-1 type-control font-semibold text-foreground tabular-nums"
      >
        {label}
        <ChevronDown className="size-icon-sm text-muted-foreground" />
      </span>
    </div>
  );
}

interface ChartPresentationControlsProps {
  volumeVisible: boolean;
  onToggleVolume: () => void;
}

function ChartPresentationControls({
  volumeVisible,
  onToggleVolume,
}: ChartPresentationControlsProps) {
  return (
    <fieldset
      aria-label="Chart display"
      data-chart-presentation-controls
      className="flex shrink-0 items-center gap-0.5"
    >
      <button
        type="button"
        aria-label="Volume"
        aria-pressed={volumeVisible}
        onClick={onToggleVolume}
        className={chipClass(volumeVisible)}
      >
        VOL
      </button>
    </fieldset>
  );
}

interface ChartActionButtonProps {
  label: string;
  pressed?: boolean | undefined;
  onClick: () => void;
  icon: LucideIcon;
  badge?: ReactNode;
}

function ChartActionButton({ label, pressed, onClick, icon, badge }: ChartActionButtonProps) {
  return (
    <MobileGlassIconButton
      label={label}
      icon={icon}
      size="secondary"
      surface="flat"
      pressed={pressed}
      badge={badge}
      onClick={onClick}
    />
  );
}

function CountBadge({ count }: { count: number }) {
  return (
    <span className="absolute -top-0.5 -right-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 type-label font-bold text-primary-foreground tabular-nums select-none">
      {count}
    </span>
  );
}

interface RootToolbarProps {
  readonly interval: string;
  readonly onIntervalChange: (interval: string) => void;
  readonly volumeVisible: boolean;
  readonly onToggleVolume: () => void;
}

function RootToolbar({
  interval,
  onIntervalChange,
  volumeVisible,
  onToggleVolume,
}: RootToolbarProps) {
  return (
    <div className="flex min-h-(--hit-min) min-w-0 items-center gap-0.5 overflow-x-auto scrollbar-none px-1">
      <FlatIntervalSelect
        ariaLabel="Chart interval"
        value={interval}
        label={INTERVAL_LABELS.get(interval) ?? interval}
        options={ALL_INTERVALS}
        onChange={onIntervalChange}
      />
      <span aria-hidden="true" className="mx-0.5 h-3.5 w-px shrink-0 bg-border/70" />
      <ChartPresentationControls volumeVisible={volumeVisible} onToggleVolume={onToggleVolume} />
    </div>
  );
}

interface DetailToolbarProps extends RootToolbarProps {
  readonly alertCount: number;
  readonly onOpenAlerts: () => void;
  readonly activeIndicators: ActiveIndicator[];
  readonly onResetOverlays: () => void;
  readonly onRefresh: () => void;
  readonly isFullscreen: boolean;
  readonly onToggleFullscreen: () => void;
  readonly onOpenIndicators: () => void;
}

function DetailToolbar({
  interval,
  onIntervalChange,
  volumeVisible,
  onToggleVolume,
  alertCount,
  onOpenAlerts,
  activeIndicators,
  onResetOverlays,
  onRefresh,
  isFullscreen,
  onToggleFullscreen,
  onOpenIndicators,
}: DetailToolbarProps) {
  const indicatorCount = activeIndicators.length;
  const intervalLabel = INTERVAL_LABELS.get(interval) ?? interval;
  const isDetailInterval = DETAIL_INTERVAL_VALUES.has(interval);

  return (
    <div className="flex min-h-(--hit-min) min-w-0 flex-wrap items-center gap-x-0.5 gap-y-2 px-1">
      <fieldset aria-label="Chart interval" className="flex items-center gap-0.5">
        {DETAIL_INTERVAL_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={interval === option.value}
            onClick={() => {
              onIntervalChange(option.value);
            }}
            className={chipClass(interval === option.value)}
          >
            {option.label}
          </button>
        ))}
        <FlatIntervalSelect
          ariaLabel="More intervals"
          value={isDetailInterval ? "" : interval}
          label={isDetailInterval ? "More" : intervalLabel}
          options={MORE_INTERVAL_OPTIONS}
          placeholderLabel="More"
          onChange={onIntervalChange}
        />
      </fieldset>

      <span aria-hidden="true" className="mx-0.5 h-3.5 w-px shrink-0 bg-border/70" />

      <ChartPresentationControls volumeVisible={volumeVisible} onToggleVolume={onToggleVolume} />

      <div className="ms-auto flex items-center gap-2">
        <ChartActionButton
          label={alertCount > 0 ? `Alerts, ${alertCount} active` : "Alerts"}
          icon={Bell}
          onClick={onOpenAlerts}
          badge={alertCount > 0 ? <CountBadge count={alertCount} /> : undefined}
        />

        <ChartActionButton
          label={indicatorCount > 0 ? `Indicators, ${indicatorCount} active` : "Indicators"}
          icon={Settings2}
          onClick={onOpenIndicators}
          badge={indicatorCount > 0 ? <CountBadge count={indicatorCount} /> : undefined}
        />

        {indicatorCount > 0 ? (
          <ChartActionButton
            label="Reset all overlays"
            icon={RefreshCcw}
            onClick={onResetOverlays}
          />
        ) : null}

        <ChartActionButton label="Refresh chart" icon={RefreshCw} onClick={onRefresh} />

        <ChartActionButton
          label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
          icon={isFullscreen ? Minimize2 : Maximize2}
          pressed={isFullscreen}
          onClick={onToggleFullscreen}
        />
      </div>
    </div>
  );
}

export const MobileChartToolbar = memo(function MobileChartToolbar({
  mode,
  interval,
  onIntervalChange,
  alertCount,
  onOpenAlerts,
  activeIndicators,
  onResetOverlays,
  onRefresh,
  isFullscreen,
  onToggleFullscreen,
  volumeVisible,
  onToggleVolume,
  onOpenIndicators,
}: MobileChartToolbarProps) {
  return (
    <div
      data-mobile-chart-toolbar
      data-chart-toolbar-mode={mode}
      className="flex w-full min-w-0 shrink-0 flex-col border-b border-border/60"
    >
      {mode === "root" ? (
        <RootToolbar
          interval={interval}
          onIntervalChange={onIntervalChange}
          volumeVisible={volumeVisible}
          onToggleVolume={onToggleVolume}
        />
      ) : (
        <DetailToolbar
          interval={interval}
          onIntervalChange={onIntervalChange}
          volumeVisible={volumeVisible}
          onToggleVolume={onToggleVolume}
          alertCount={alertCount}
          onOpenAlerts={onOpenAlerts}
          activeIndicators={activeIndicators}
          onResetOverlays={onResetOverlays}
          onRefresh={onRefresh}
          isFullscreen={isFullscreen}
          onToggleFullscreen={onToggleFullscreen}
          onOpenIndicators={onOpenIndicators}
        />
      )}
    </div>
  );
});
