/// <reference types="bun-types" />
/*
 * HUMAN-CHECK: a real canvas tap-to-inspect gesture, native fullscreen, and touch-drag
 * arbitration need a device; this contract pins the engine wiring and the fallback path.
 */
import "../../../../test/setup";
import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { readFileSync } from "node:fs";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, waitFor, within } from "@testing-library/react";
import { createRef, useEffect, useState, type ReactElement } from "react";
import { MemoryRouter } from "react-router";
import {
  AVAILABLE_INDICATORS,
  createIndicatorInstanceId,
  getIndicatorBaseId,
  normalizeIndicatorParams,
  type ActiveIndicator,
  type ChartDataPoint,
  type IndicatorConfig,
} from "@0xsignal/shared";

import * as alertLevelsModule from "@/features/asset-detail/hooks/use-alert-levels";
import * as chartEngineModule from "@/features/chart/hooks/use-chart-engine";
import * as chartFeedModule from "@/features/chart/hooks/use-chart-feed";
import * as runtimeModule from "@/features/chart/hooks/use-chart-runtime";
import * as indicatorsModule from "@/features/chart/hooks/use-indicators";
import * as previewModule from "@/features/alerts/lib/preview";
import * as metaModule from "@/features/trade/hooks/use-hyperliquid-meta";
import { ChartCanvas } from "@/features/chart/components/chart-canvas";
import { ChartPanel } from "@/features/chart/components/chart-panel";
import { IndicatorModal } from "@/features/chart/components/indicator-modal";
import { HoverProvider } from "@/features/chart/contexts/hover-context";
import { CHART_INTERVAL_RESTORE_MS } from "@/lib/timing";
import { MobileChartPanel } from "@/features/asset-detail/mobile/mobile-chart-panel";
import { MobileChartToolbar } from "@/features/asset-detail/mobile/mobile-chart-toolbar";
import { stubModule, type ModuleStubScope } from "../../../../test/isolate";
import { cleanup, fireEvent, renderDom } from "../../../../test/render";

const noop = (): void => undefined;
const REM_PX = 16;
const COMPACT_REM = 30;
const EXPANDED_REM = 70;
const UTILITIES_SOURCE = readFileSync(
  new URL("../../../styles/utilities.css", import.meta.url),
  "utf8",
);

const candles: ChartDataPoint[] = [
  { time: 1_700_000_000, open: 10, high: 11, low: 9, close: 10, volume: 1 },
  { time: 1_700_000_060, open: 50, high: 55, low: 45, close: 50, volume: 2 },
  { time: 1_700_000_120, open: 100, high: 101, low: 99, close: 100.25, volume: 3 },
];
const LAST_PRICE = 100.25;
const TAPPED_PRICE = 50;

const overlayIndicators = AVAILABLE_INDICATORS.filter((indicator) => indicator.overlayOnPrice);
const SEED_CONFIG = overlayIndicators.at(-1)!;
const ADD_CONFIG = overlayIndicators[0]!;

const makeActive = (config: IndicatorConfig): ActiveIndicator => {
  const params = normalizeIndicatorParams(config);
  return {
    instanceId: createIndicatorInstanceId(config, params),
    config,
    params,
    visible: true,
  };
};

const escapeRegExp = (value: string): string => value.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&");

interface ChartEngineParams {
  onCrosshairMove: (candle: ChartDataPoint | null) => void;
  onPriceClick?: ((price: number) => void) | undefined;
}

let engineParams: ChartEngineParams | null = null;
let engineMounts = 0;
let feedSubscriptions = 0;
let resetCalls = 0;
let retryCalls = 0;
let indicatorState: ActiveIndicator[] = [];
let seedActive: ActiveIndicator[] = [];
let volumeVisibility: boolean[] = [];
let scopes: ModuleStubScope[] = [];
let client: QueryClient;

const volumeSeriesStub = {
  applyOptions: (options: { visible?: boolean }): void => {
    if (options.visible !== undefined) volumeVisibility.push(options.visible);
  },
};

const useChartEngineStub = (params: ChartEngineParams) => {
  useEffect(() => {
    engineParams = params;
  });
  useEffect(() => {
    engineMounts += 1;
    return () => {
      engineMounts -= 1;
    };
  }, []);
  return { chart: null, candlestickSeries: null, volumeSeries: volumeSeriesStub };
};

const useChartFeedStub = (_params: { symbol: string; interval: string }) => {
  useEffect(() => {
    feedSubscriptions += 1;
    return () => {
      feedSubscriptions -= 1;
    };
  }, []);
  return {
    candles,
    isLoading: false,
    hasMoreCandles: false,
    handleLoadMore: noop,
    markers: [],
    candleError: null,
    retryCandles: () => {
      retryCalls += 1;
    },
  };
};

const useIndicatorsStub = ({ data: _data = [] }: { data?: ChartDataPoint[] } = {}) => {
  const [activeIndicators, setActiveIndicators] = useState<ActiveIndicator[]>(() =>
    seedActive.map((indicator) => ({ ...indicator, params: { ...indicator.params } })),
  );
  useEffect(() => {
    indicatorState = activeIndicators;
  }, [activeIndicators]);

  return {
    activeIndicators,
    indicatorData: new Map(),
    handleAddIndicator: (config: IndicatorConfig) => {
      const next = makeActive(config);
      setActiveIndicators((prev) =>
        prev.some((indicator) => indicator.instanceId === next.instanceId) ? prev : [...prev, next],
      );
    },
    handleRemoveIndicator: (indicatorId: string) => {
      setActiveIndicators((prev) =>
        prev.filter(
          (indicator) =>
            indicator.instanceId !== indicatorId &&
            getIndicatorBaseId(indicator.instanceId) !== indicatorId,
        ),
      );
    },
    handleResetAll: () => {
      resetCalls += 1;
      setActiveIndicators([]);
    },
    hasActiveOverlays: activeIndicators.length > 0,
  };
};

const useHyperliquidMetaStub = () => ({
  meta: [],
  state: { status: "ready" as const, data: [], stale: false },
  refetch: noop,
  isLoading: false,
  error: null,
  getPrecision: (_symbol: string) => ({ pxDecimals: 2, szDecimals: 4, maxLeverage: 50 }),
  getAssetIndex: (_symbol: string) => 0,
  precisionMap: new Map(),
});

function setViewportWidth(widthRem: number): void {
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    writable: true,
    value: widthRem * REM_PX,
  });
}

function resizeViewport(widthRem: number): void {
  setViewportWidth(widthRem);
  act(() => {
    window.dispatchEvent(new window.Event("resize"));
  });
}

function setVisibility(state: "hidden" | "visible"): void {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
  Object.defineProperty(document, "hidden", {
    configurable: true,
    get: () => state === "hidden",
  });
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

async function setInputValue(input: HTMLInputElement, value: string): Promise<void> {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input) as object, "value")?.set?.call(
    input,
    value,
  );
  fireEvent.focusIn(input);
  fireEvent.keyUp(input);
  fireEvent.change(input);
  await Promise.resolve();
}

interface ChartHarnessProps {
  initialInterval?: string;
  hidden?: boolean;
  alertCount?: number;
  mode?: "root" | "detail";
  height?: "standard" | "focus";
  onIntervalChange?: ((interval: string) => void) | undefined;
  onOpenAlert?: ((price: number | null) => void) | undefined;
  onOpenDetail?: (() => void) | undefined;
}

function ChartHarness({
  initialInterval = "1h",
  hidden = false,
  alertCount,
  mode,
  height = "standard",
  onIntervalChange,
  onOpenAlert = noop,
  onOpenDetail,
}: ChartHarnessProps) {
  const [interval, setIntervalValue] = useState(initialInterval);

  const handleIntervalChange = (next: string): void => {
    setIntervalValue(next);
    onIntervalChange?.(next);
  };

  return (
    <div hidden={hidden}>
      <MobileChartPanel
        symbol="BTC"
        interval={interval}
        height={height}
        onIntervalChange={handleIntervalChange}
        onOpenAlert={onOpenAlert}
        {...(alertCount === undefined ? {} : { alertCount })}
        {...(mode === undefined ? {} : { mode })}
        {...(onOpenDetail === undefined ? {} : { onOpenDetail })}
      />
    </div>
  );
}

const harnessElement = (props: ChartHarnessProps = {}): ReactElement => (
  <QueryClientProvider client={client}>
    <MemoryRouter>
      <ChartHarness {...props} />
    </MemoryRouter>
  </QueryClientProvider>
);

const sharedCanvas = (
  showOhlc?: boolean,
  activeIndicators: ActiveIndicator[] = [],
): ReactElement => (
  <HoverProvider>
    <ChartCanvas
      chart={null}
      candlestickSeries={null}
      candles={candles}
      loadError={false}
      markers={[]}
      interval="1h"
      onIntervalChange={noop}
      activeIndicators={activeIndicators}
      onAddIndicator={noop}
      onRemoveIndicator={noop}
      onResetAll={noop}
      hasActiveOverlays={false}
      isFullscreen={false}
      onToggleFullscreen={noop}
      chartContainerRef={createRef<HTMLDivElement>()}
      {...(showOhlc === undefined ? {} : { showOhlc })}
    />
  </HoverProvider>
);

const renderHarness = (props: ChartHarnessProps = {}) => renderDom(harnessElement(props));

const required = (selector: string): HTMLElement => {
  const element = document.querySelector<HTMLElement>(selector);
  if (element === null) throw new Error(`missing ${selector}`);
  return element;
};

const toolbar = () => within(required("[data-mobile-chart-toolbar]"));
const host = () => required("[data-mobile-chart]");
const presentation = (name: "sheet" | "dialog"): HTMLElement =>
  required(`[data-presentation="${name}"]`);

const indicatorButtonText = (): string => {
  const button = toolbar().getByRole("button", { name: /indicators/i });
  return `${button.textContent ?? ""} ${button.getAttribute("aria-label") ?? ""}`;
};

const expectSingleRuntime = (): void => {
  expect(engineMounts).toBe(1);
  expect(feedSubscriptions).toBe(1);
  expect(document.querySelectorAll("[data-mobile-chart]").length).toBe(1);
};

describe("mobile chart composition", () => {
  test("renders one flat full-width chart host with interval and volume controls and no indicator chips", () => {
    const onIntervalChange = mock((_interval: string) => {});
    const view = renderHarness({ onIntervalChange });

    expect(MobileChartToolbar).toBeDefined();
    expect(view.container.querySelectorAll("[data-mobile-chart-toolbar]").length).toBe(1);
    expect(host().dataset.chartMode).toBe("root");
    expect(host().className).toContain("w-full");
    expect(host().className).toContain("min-w-0");
    expect(host().className).toContain("h-[40dvh]");
    expect(host().className).toContain("max-h-[22.5rem]");
    expect(host().className).toContain("overflow-hidden");
    expect("material" in host().dataset).toBe(false);
    expect(host().className).not.toContain("backdrop-blur");
    expect(host().className).not.toMatch(/\brounded-/);
    expect(host().querySelector('[data-role="card"]') === null).toBe(true);
    expect(host().querySelector('[data-role="pane"]') === null).toBe(true);
    const toolbarElement = required("[data-mobile-chart-toolbar]");
    const chipRow = toolbarElement.firstElementChild;
    expect(chipRow?.className).toContain("overflow-x-auto");
    expect(chipRow?.className).toContain("px-1");
    expect(toolbarElement.querySelectorAll("[data-material]").length).toBe(0);
    expect(toolbar().queryByRole("radiogroup") === null).toBe(true);
    expectSingleRuntime();
    expect(document.querySelector('[data-layout="workspace"]') === null).toBe(true);

    const interval = toolbar().getByRole("combobox", {
      name: "Chart interval",
    }) as HTMLSelectElement;
    expect(interval.value).toBe("1h");
    fireEvent.change(interval, { target: { value: "5m" } });
    expect(onIntervalChange).toHaveBeenCalledWith("5m");
    expect(
      (toolbar().getByRole("combobox", { name: "Chart interval" }) as HTMLSelectElement).value,
    ).toBe("5m");

    for (const label of ["MA", "EMA", "BOLL", "MACD", "RSI"]) {
      expect(toolbar().queryByRole("button", { name: label })).toBeNull();
    }
    expect(toolbar().queryByRole("group", { name: "Chart indicators" })).toBeNull();
    expect(toolbarElement.querySelector("[data-chart-indicator-toggles]") === null).toBe(true);
    expect(toolbar().getByRole("button", { name: "Volume" })).toBeDefined();
    expectSingleRuntime();
  });

  test("toggles the real volume series without a duplicate chart-type control", () => {
    renderHarness();

    const volumeToggle = toolbar().getByRole("button", { name: "Volume" });
    expect(volumeToggle.getAttribute("aria-pressed")).toBe("true");
    expect(volumeToggle.className).toContain("hit-area");
    expect(volumeVisibility.at(-1)).toBe(true);

    fireEvent.click(volumeToggle);
    expect(toolbar().getByRole("button", { name: "Volume" }).getAttribute("aria-pressed")).toBe(
      "false",
    );
    expect(volumeVisibility.at(-1)).toBe(false);

    fireEvent.click(toolbar().getByRole("button", { name: "Volume" }));
    expect(toolbar().getByRole("button", { name: "Volume" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(volumeVisibility.at(-1)).toBe(true);

    expect(toolbar().queryByRole("button", { name: /chart type/i }) === null).toBe(true);
    const toolbarElement = required("[data-mobile-chart-toolbar]");
    expect(toolbarElement.querySelector("[data-chart-type]") === null).toBe(true);
    expectSingleRuntime();
  });

  test("pins the time-scale left edge so the first axis label renders in full", () => {
    const applied: unknown[] = [];
    const fakeChart = {
      timeScale: () => ({
        applyOptions: (options: unknown) => {
          applied.push(options);
        },
      }),
    };
    const scope = stubModule(runtimeModule, () => ({
      useChartRuntime: () => ({ chart: fakeChart, candlestickSeries: null, volumeSeries: null }),
    }));

    try {
      renderHarness();
      expect(applied).toContainEqual({ fixLeftEdge: true });
    } finally {
      scope.restore();
    }
  });

  test("switches root and detail modes without remounting the runtime", () => {
    const view = renderHarness();

    expect(host().dataset.chartMode).toBe("root");
    expect(host().dataset.chartHeight).toBe("standard");
    expect(host().className).toContain("h-[40dvh]");
    expect(host().className).toContain("max-h-[22.5rem]");
    expectSingleRuntime();

    view.rerender(harnessElement({ height: "focus" }));

    expect(host().dataset.chartMode).toBe("detail");
    expect(host().dataset.chartHeight).toBe("focus");
    expect(host().className).toMatch(/h-\[(?:5[5-9]|60)dvh\]/);
    expect(host().className).not.toContain("max-h-[22.5rem]");
    expect(toolbar().getByRole("button", { name: "4h" })).toBeDefined();
    expect(toolbar().queryByRole("button", { name: "MA" })).toBeNull();
    expect(toolbar().getByRole("button", { name: /indicators/i })).toBeDefined();
    expect(toolbar().getByRole("button", { name: /fullscreen/i })).toBeDefined();
    fireEvent.click(toolbar().getByRole("button", { name: "Refresh chart" }));
    expect(retryCalls).toBe(1);
    expect(document.querySelectorAll("[data-mobile-chart]").length).toBe(1);
    expectSingleRuntime();

    view.rerender(harnessElement({ mode: "root" }));

    expect(host().dataset.chartMode).toBe("root");
    expect(host().className).toContain("h-[40dvh]");
    expectSingleRuntime();
  });
});

describe("mobile chart alerts", () => {
  test("opens the shared alert sheet on compact and a dialog on expanded with the current price", async () => {
    const onOpenAlert = mock((_price: number | null) => {});
    const compact = renderHarness({ mode: "detail", alertCount: 3, onOpenAlert });

    const alertsButton = toolbar().getByRole("button", { name: /alerts/i });
    const label = `${alertsButton.textContent ?? ""} ${alertsButton.getAttribute("aria-label") ?? ""}`;
    expect(label).toContain("3");
    fireEvent.click(alertsButton);

    const sheet = await waitFor(() => presentation("sheet"));
    expect((within(sheet).getByLabelText("Price") as HTMLInputElement).value).toBe(
      String(LAST_PRICE),
    );
    expect(onOpenAlert).toHaveBeenCalledWith(LAST_PRICE);
    expect(document.querySelector('[data-layout="workspace"]') === null).toBe(true);
    expectSingleRuntime();

    compact.unmount();
    resizeViewport(EXPANDED_REM);

    renderHarness({ mode: "detail", alertCount: 3 });
    fireEvent.click(toolbar().getByRole("button", { name: /alerts/i }));

    const dialog = await waitFor(() => presentation("dialog"));
    expect(document.querySelector('[data-presentation="sheet"]') === null).toBe(true);
    expect((within(dialog).getByLabelText("Price") as HTMLInputElement).value).toBe(
      String(LAST_PRICE),
    );
  });
});

describe("mobile chart indicators", () => {
  const openIndicatorSheet = async (): Promise<HTMLElement> => {
    fireEvent.click(toolbar().getByRole("button", { name: /indicators/i }));
    return waitFor(() => {
      const element = document.querySelector<HTMLElement>(
        '[data-presentation="sheet"][data-detent="large"]',
      );
      if (element === null) throw new Error("missing indicator sheet");
      return element;
    });
  };

  test("opens a content-height sheet with one tab level, search and a centered empty state", async () => {
    renderHarness({ mode: "detail" });

    const sheet = await openIndicatorSheet();
    expect(sheet.className).toContain("h-fit");
    expect(sheet.className).toContain("max-h-[88dvh]");
    expect(document.querySelector('[data-layout="workspace"]') === null).toBe(true);

    const scoped = within(sheet);
    expect(scoped.getByRole("heading", { name: "Indicators" })).toBeDefined();
    expect(scoped.getByRole("button", { name: "Close" })).toBeDefined();
    expect(sheet.querySelectorAll("[data-indicator-tabs]").length).toBe(1);

    const categories = scoped.getByRole("group", { name: "Indicator categories" });
    expect(within(categories).getAllByRole("button").length).toBe(3);

    const activeTab = scoped.getByRole("button", { name: /^active/i });
    expect(activeTab.getAttribute("aria-pressed")).toBe("true");
    expect(scoped.getByRole("button", { name: /^overlays/i }).getAttribute("aria-pressed")).toBe(
      "false",
    );

    const empty = sheet.querySelector<HTMLElement>("[data-indicator-empty]");
    expect(empty === null).toBe(false);
    expect(within(empty!).getByText("No active indicators")).toBeDefined();
    expect(scoped.queryByLabelText("Search indicators") === null).toBe(true);

    fireEvent.click(scoped.getByRole("button", { name: /browse indicators/i }));

    expect(scoped.getByRole("button", { name: /^overlays/i }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(scoped.getByLabelText("Search indicators")).toBeDefined();
    expect(scoped.getAllByRole("listitem").length).toBeGreaterThan(0);
    expectSingleRuntime();
  });

  test("switches tabs, toggles rows and keeps the empty state populated", async () => {
    renderHarness({ mode: "detail" });

    const sheet = await openIndicatorSheet();
    const scoped = within(sheet);
    fireEvent.click(scoped.getByRole("button", { name: /^overlays/i }));

    const rowName = new RegExp(`^${escapeRegExp(ADD_CONFIG.name)}`);
    expect(scoped.getByRole("button", { name: rowName })).toBeDefined();

    fireEvent.click(scoped.getByRole("button", { name: `Add ${ADD_CONFIG.name}` }));
    expect(indicatorState).toHaveLength(1);
    expect(scoped.getByRole("button", { name: `Remove ${ADD_CONFIG.name}` })).toBeDefined();
    expect(scoped.getByRole("button", { name: /^active/i }).textContent).toContain("1");
    expect(toolbar().getByRole("button", { name: /indicators, 1 active/i })).toBeDefined();

    fireEvent.click(scoped.getByRole("button", { name: /^active/i }));
    expect(scoped.getByRole("button", { name: rowName })).toBeDefined();

    fireEvent.click(scoped.getByRole("button", { name: `Remove ${ADD_CONFIG.name}` }));
    expect(indicatorState).toHaveLength(0);
    expect(scoped.getByText("No active indicators")).toBeDefined();
    expect(scoped.getByRole("button", { name: /^active/i }).textContent).toContain("0");
    expectSingleRuntime();
  });

  test("opens indicator settings as a second in-sheet view with add, update and delete", async () => {
    seedActive = [makeActive(SEED_CONFIG)];
    renderHarness({ mode: "detail" });

    const sheet = await openIndicatorSheet();
    const scoped = within(sheet);

    fireEvent.click(
      scoped.getByRole("button", { name: new RegExp(`^${escapeRegExp(SEED_CONFIG.name)}`) }),
    );
    expect(scoped.getAllByRole("heading", { name: "Indicator Settings" }).length).toBeGreaterThan(
      0,
    );
    expect(scoped.getByRole("button", { name: /^update$/i })).toBeDefined();
    expect(scoped.getByRole("button", { name: /^delete$/i })).toBeDefined();
    expect(sheet.querySelector("[data-indicator-tabs]") === null).toBe(true);

    fireEvent.click(scoped.getByRole("button", { name: /back to indicators/i }));
    expect(sheet.querySelectorAll("[data-indicator-tabs]").length).toBe(1);
    expect(
      scoped.getByRole("button", { name: new RegExp(`^${escapeRegExp(SEED_CONFIG.name)}`) }).dataset
        .selected,
    ).toBe("");

    fireEvent.click(scoped.getByRole("button", { name: /^overlays/i }));
    fireEvent.click(
      scoped.getByRole("button", { name: new RegExp(`^${escapeRegExp(ADD_CONFIG.name)}`) }),
    );
    expect(scoped.getByRole("button", { name: /^add$/i })).toBeDefined();
    fireEvent.click(scoped.getByRole("button", { name: /^add$/i }));
    expect(indicatorState).toHaveLength(2);
    expectSingleRuntime();

    fireEvent.click(toolbar().getByRole("button", { name: /reset all overlays/i }));
    expect(resetCalls).toBe(1);
    expect(indicatorState).toHaveLength(0);
    expect(toolbar().queryByRole("button", { name: /reset all overlays/i }) === null).toBe(true);
    expect(indicatorButtonText()).not.toContain("1");
  });

  test("filters the category with search and clears back to the full list", async () => {
    seedActive = [makeActive(SEED_CONFIG)];
    renderHarness({ mode: "detail" });

    const sheet = await openIndicatorSheet();
    const scoped = within(sheet);
    const search = scoped.getByLabelText("Search indicators") as HTMLInputElement;

    await setInputValue(search, "zzzz");
    expect((scoped.getByLabelText("Search indicators") as HTMLInputElement).value).toBe("zzzz");
    await waitFor(() => {
      expect(scoped.getByText("No matches")).toBeDefined();
    });
    expect(scoped.getByText(/nothing matches "zzzz"/i)).toBeDefined();

    fireEvent.click(scoped.getByRole("button", { name: /show all/i }));
    await waitFor(() => {
      expect(
        scoped.getByRole("button", { name: new RegExp(`^${escapeRegExp(SEED_CONFIG.name)}`) }),
      ).toBeDefined();
    });

    fireEvent.click(scoped.getByRole("button", { name: /^overlays/i }));
    const overlaySearch = scoped.getByLabelText("Search indicators") as HTMLInputElement;
    await setInputValue(overlaySearch, "simple");
    await waitFor(() => {
      expect(scoped.getByRole("button", { name: /^simple moving average/i })).toBeDefined();
    });
    expect(scoped.getAllByRole("listitem").length).toBe(1);
    expectSingleRuntime();
  });
});

describe("mobile chart indicator surface", () => {
  test("keeps the floating indicator legend off the mobile plot while desktop keeps it", () => {
    seedActive = [makeActive(SEED_CONFIG)];
    const mobile = renderHarness({ mode: "detail" });

    const mobileLegend = required("[data-mobile-chart]").querySelector("[data-indicator-legend]");
    expect(mobileLegend === null).toBe(false);
    expect(mobileLegend?.textContent?.trim().length).toBeGreaterThan(0);
    expect(UTILITIES_SOURCE).toMatch(
      /\[data-mobile-chart\]\s+\[data-indicator-legend\]\s*\{\s*display:\s*none;?\s*\}/,
    );
    expectSingleRuntime();
    mobile.unmount();

    const desktop = renderDom(sharedCanvas(true, [makeActive(SEED_CONFIG)]));
    const desktopLegend = desktop.container.querySelector("[data-indicator-legend]");
    expect(desktopLegend === null).toBe(false);
    expect(desktopLegend?.textContent?.trim().length).toBeGreaterThan(0);
    expect(desktopLegend?.closest("[data-mobile-chart]") === null).toBe(true);
    desktop.unmount();
  });

  test("opens the indicator sheet from the detail toolbar without chart chips or a tablist", async () => {
    renderHarness({ mode: "detail" });

    for (const label of ["MA", "EMA", "BOLL", "MACD", "RSI"]) {
      expect(toolbar().queryByRole("button", { name: label })).toBeNull();
    }
    expect(toolbar().queryByRole("tablist") === null).toBe(true);
    const toolbarElement = required("[data-mobile-chart-toolbar]");
    expect(toolbarElement.querySelector("[data-chart-indicator-toggles]") === null).toBe(true);

    fireEvent.click(toolbar().getByRole("button", { name: /indicators/i }));
    const sheet = await waitFor(() => presentation("sheet"));
    expect(within(sheet).getByRole("heading", { name: "Indicators" })).toBeDefined();
    expectSingleRuntime();
  });
});

describe("mobile chart fullscreen", () => {
  test("toggles the fallback surface and exits it after an interval change", async () => {
    const onIntervalChange = mock((_interval: string) => {});
    renderHarness({ mode: "detail", onIntervalChange });

    fireEvent.click(toolbar().getByRole("button", { name: "Enter fullscreen" }));
    expect(
      toolbar().getByRole("button", { name: "Exit fullscreen" }).getAttribute("aria-pressed"),
    ).toBe("true");

    fireEvent.click(toolbar().getByRole("button", { name: "4h" }));
    expect(onIntervalChange).toHaveBeenCalledWith("4h");

    await waitFor(
      () => {
        const enter = toolbar().getByRole("button", { name: "Enter fullscreen" });
        expect(enter.getAttribute("aria-pressed")).toBe("false");
      },
      { timeout: CHART_INTERVAL_RESTORE_MS + 500 },
    );
    expectSingleRuntime();
  });
});

describe("mobile chart tap-to-inspect", () => {
  test("selects the tapped candle for the alert price with the OHLC capsule hidden", async () => {
    const onOpenAlert = mock((_price: number | null) => {});
    const view = renderHarness({ mode: "detail", onOpenAlert });

    expect(Object.hasOwn(host().dataset, "tapInspect")).toBe(true);
    expect(typeof engineParams?.onPriceClick).toBe("function");
    expect(host().querySelector('[data-role="overlay"]') === null).toBe(true);

    act(() => {
      engineParams?.onPriceClick?.(TAPPED_PRICE);
    });

    expect(host().querySelector('[data-role="overlay"]') === null).toBe(true);

    fireEvent.click(toolbar().getByRole("button", { name: /alerts/i }));
    const sheet = await waitFor(() => presentation("sheet"));
    expect((within(sheet).getByLabelText("Price") as HTMLInputElement).value).toBe(
      String(TAPPED_PRICE),
    );
    expect(onOpenAlert).toHaveBeenLastCalledWith(TAPPED_PRICE);
    expect(view.container.querySelectorAll("[data-mobile-chart]").length).toBe(1);
    expectSingleRuntime();
  });
});

describe("chart OHLC presentation", () => {
  test("keeps the shared capsule by default and drops it when the mobile host opts out", () => {
    const shared = renderDom(sharedCanvas());
    expect(shared.container.querySelector('[data-role="overlay"]') === null).toBe(false);
    shared.unmount();

    const optedOut = renderDom(sharedCanvas(false));
    expect(optedOut.container.querySelector('[data-role="overlay"]') === null).toBe(true);
    optedOut.unmount();
  });
});

describe("mobile chart root tap-to-detail", () => {
  test("opens the detail once for a clean tap and ignores drags and pinches", () => {
    const onOpenDetail = mock(() => {});
    renderHarness({ onOpenDetail });

    const surface = required("[data-chart-tap-surface]");
    expect(host().dataset.chartMode).toBe("root");

    fireEvent.pointerDown(surface, { pointerId: 1, button: 0, clientX: 120, clientY: 140 });
    fireEvent.pointerUp(surface, { pointerId: 1, button: 0, clientX: 121, clientY: 141 });
    expect(onOpenDetail).toHaveBeenCalledTimes(1);

    fireEvent.pointerDown(surface, { pointerId: 2, button: 0, clientX: 120, clientY: 140 });
    fireEvent.pointerMove(surface, { pointerId: 2, clientX: 160, clientY: 150 });
    fireEvent.pointerUp(surface, { pointerId: 2, button: 0, clientX: 160, clientY: 150 });
    expect(onOpenDetail).toHaveBeenCalledTimes(1);

    fireEvent.pointerDown(surface, { pointerId: 3, button: 0, clientX: 80, clientY: 80 });
    fireEvent.pointerDown(surface, { pointerId: 4, button: 0, clientX: 120, clientY: 120 });
    fireEvent.pointerUp(surface, { pointerId: 3, button: 0, clientX: 80, clientY: 80 });
    fireEvent.pointerUp(surface, { pointerId: 4, button: 0, clientX: 120, clientY: 120 });
    expect(onOpenDetail).toHaveBeenCalledTimes(1);

    expectSingleRuntime();
  });
});

describe("mobile chart state preservation", () => {
  test("keeps one engine, one feed and the active indicators across rerenders, interval and visibility", () => {
    seedActive = [makeActive(ADD_CONFIG)];
    const view = renderHarness({ mode: "detail" });

    const preserved = (): void => {
      expect([engineMounts, feedSubscriptions, indicatorState.length]).toEqual([1, 1, 1]);
    };
    const visibleState = (): void => {
      preserved();
      expect(indicatorButtonText()).toContain("1");
    };

    visibleState();
    view.rerender(harnessElement({ mode: "detail", hidden: true }));
    preserved();

    view.rerender(harnessElement({ mode: "detail", hidden: false }));
    visibleState();

    fireEvent.click(toolbar().getByRole("button", { name: "4h" }));
    visibleState();

    setVisibility("hidden");
    preserved();

    setVisibility("visible");
    visibleState();
    expect(view.container.querySelectorAll("[data-mobile-chart]").length).toBe(1);
  });
});

describe("desktop chart contract", () => {
  test("ChartPanel and the desktop indicator modal keep their existing composition", async () => {
    const panel = renderDom(
      <ChartPanel
        panelRef={createRef<HTMLDivElement>()}
        isFullscreen={false}
        isFallbackFullscreen={false}
      >
        <span>desktop chart</span>
      </ChartPanel>,
    );
    expect(panel.getByText("desktop chart")).toBeDefined();
    expect(panel.container.querySelector(".chart-panel")).not.toBeNull();
    panel.unmount();

    renderDom(
      <IndicatorModal
        activeIndicators={[]}
        onAddIndicator={noop}
        onRemoveIndicator={noop}
        open
        onOpenChange={noop}
      />,
    );

    const dialog = await waitFor(() =>
      within(document.body).getByRole("dialog", { name: "Indicator Settings" }),
    );
    expect(dialog.dataset.layout).toBe("workspace");
    expect(within(dialog).getByRole("button", { name: /^active/i })).toBeDefined();
  });
});

beforeEach(() => {
  engineParams = null;
  engineMounts = 0;
  feedSubscriptions = 0;
  resetCalls = 0;
  retryCalls = 0;
  indicatorState = [];
  seedActive = [];
  volumeVisibility = [];
  scopes = [];
  setViewportWidth(COMPACT_REM);
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => "visible",
  });
  Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
  document.body.style.overflow = "";
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  scopes = [
    stubModule(chartFeedModule, () => ({ useChartFeed: useChartFeedStub })),
    stubModule(chartEngineModule, () => ({ useChartEngine: useChartEngineStub })),
    stubModule(indicatorsModule, () => ({ useIndicators: useIndicatorsStub })),
    stubModule(metaModule, () => ({ useHyperliquidMeta: useHyperliquidMetaStub })),
    stubModule(previewModule, () => ({ usePricePreview: () => null })),
    stubModule(alertLevelsModule, () => ({
      useAlertLevels: () => ({ alertLevels: [], alertCount: 0, ruleCount: 0 }),
    })),
  ];
});

afterEach(() => {
  cleanup();
  for (const scope of scopes.splice(0)) scope.restore();
  document.querySelector("#overlay-root")?.replaceChildren();
  document.body.style.overflow = "";
});
