/// <reference types="bun-types" />
/*
 * HUMAN-CHECK: a real canvas tap-to-inspect gesture, native fullscreen, and touch-drag
 * arbitration need a device; this contract pins the engine wiring and the fallback path.
 */
import "../../../../test/setup";
import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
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
import * as indicatorModalDataModule from "@/features/chart/hooks/use-indicator-modal-data";
import * as indicatorsModule from "@/features/chart/hooks/use-indicators";
import * as previewModule from "@/features/alerts/lib/preview";
import * as metaModule from "@/features/trade/hooks/use-hyperliquid-meta";
import { ChartCanvas } from "@/features/chart/components/chart-canvas";
import { ChartPanel } from "@/features/chart/components/chart-panel";
import { IndicatorConfigPanel } from "@/features/chart/components/config-panel";
import { IndicatorModal } from "@/features/chart/components/indicator-modal";
import { HoverProvider } from "@/features/chart/contexts/hover-context";
import { MobileChartPanel } from "@/features/asset-detail/mobile/mobile-chart-panel";
import { MobileChartToolbar } from "@/features/asset-detail/mobile/mobile-chart-toolbar";
import { stubModule, type ModuleStubScope } from "../../../../test/isolate";
import { cleanup, fireEvent, renderDom } from "../../../../test/render";

const noop = (): void => undefined;
const REM_PX = 16;
const COMPACT_REM = 30;

const candles: ChartDataPoint[] = [
  { time: 1_700_000_000, open: 10, high: 11, low: 9, close: 10, volume: 1 },
  { time: 1_700_000_060, open: 50, high: 55, low: 45, close: 50, volume: 2 },
  { time: 1_700_000_120, open: 100, high: 101, low: 99, close: 100.25, volume: 3 },
];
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
    retryCandles: noop,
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
  mode?: "root" | "detail";
  height?: "standard" | "focus";
  indicatorSheetOpen?: boolean;
  onIntervalChange?: ((interval: string) => void) | undefined;
}

function ChartHarness({
  initialInterval = "1h",
  hidden = false,
  mode,
  height = "standard",
  indicatorSheetOpen,
  onIntervalChange,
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
        {...(mode === undefined ? {} : { mode })}
        {...(indicatorSheetOpen === undefined ? {} : { indicatorSheetOpen })}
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
const controlSignature = (): string[] =>
  Array.from(
    required("[data-mobile-chart-toolbar]").querySelectorAll<HTMLElement>("button, select"),
    (control) =>
      `${control.tagName}:${control.getAttribute("aria-label") ?? control.textContent}:${control.getAttribute("aria-pressed") ?? ""}`,
  );

const expectSingleRuntime = (): void => {
  expect(engineMounts).toBe(1);
  expect(feedSubscriptions).toBe(1);
  expect(document.querySelectorAll("[data-mobile-chart]").length).toBe(1);
};

describe("mobile chart composition", () => {
  test("renders one flat chart host with the chart-view preset toolbar and no indicator chips", () => {
    const onIntervalChange = mock((_interval: string) => {});
    const view = renderHarness({ onIntervalChange });

    expect(MobileChartToolbar).toBeDefined();
    expect(view.container.querySelectorAll("[data-mobile-chart-toolbar]").length).toBe(1);
    expect(host().dataset.chartMode).toBe("root");
    expect("material" in host().dataset).toBe(false);
    expect(host().className).not.toContain("backdrop-blur");
    expect(host().querySelector('[data-role="card"]') === null).toBe(true);
    expect(host().querySelector('[data-role="pane"]') === null).toBe(true);
    const toolbarElement = required("[data-mobile-chart-toolbar]");
    expect(toolbarElement.querySelectorAll("[data-material]").length).toBe(0);
    expect(toolbar().queryByRole("radiogroup") === null).toBe(true);
    expectSingleRuntime();
    expect(document.querySelector('[data-layout="workspace"]') === null).toBe(true);

    const presets = within(toolbar().getByRole("group", { name: "Chart interval" }));
    expect(presets.getAllByRole("button").map((button) => button.textContent)).toEqual([
      "15m",
      "1h",
      "4h",
      "1D",
      "More",
    ]);
    expect(presets.getByRole("button", { name: "1h" }).getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(presets.getByRole("button", { name: "4h" }));
    expect(onIntervalChange).toHaveBeenCalledWith("4h");
    expect(presets.getByRole("button", { name: "4h" }).getAttribute("aria-pressed")).toBe("true");
    expect(presets.getByRole("button", { name: "1h" }).getAttribute("aria-pressed")).toBe("false");

    // Contract update: More opens the card sheet, not an anchored menu or native select.
    const more = presets.getByRole("button", { name: /^More intervals/ });
    expect(more.textContent).toContain("More");
    expect(more.getAttribute("aria-haspopup")).toBe("dialog");
    expect(more.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(more);
    expect(more.getAttribute("aria-expanded")).toBe("true");
    const intervalSheet = view.getByRole("dialog", { name: "More intervals" });
    expect(intervalSheet.dataset.presentation).toBe("sheet");
    expect(view.queryByRole("menu")).toBeNull();
    const intervalGroup = within(intervalSheet).getByRole("radiogroup", { name: "More intervals" });
    const intervalRadios = within(intervalGroup).getAllByRole("radio") as HTMLInputElement[];
    expect(intervalRadios.every((radio) => radio.type === "radio")).toBe(true);
    expect(
      intervalRadios.map((radio) => radio.closest('[data-slot="choice-card"]')?.textContent),
    ).toEqual(["1m", "5m", "30m", "2h", "8h", "12h", "1W"]);
    expect(within(intervalGroup).queryByRole("radio", { name: "More" })).toBeNull();
    expect(intervalRadios.filter((radio) => radio.checked)).toHaveLength(0);
    expect(intervalGroup.querySelector('[data-slot="choice-card-check"]')).toBeNull();
    fireEvent.click(within(intervalGroup).getByRole("radio", { name: "5m" }));
    expect(onIntervalChange).toHaveBeenCalledWith("5m");
    expect(more.textContent).toContain("5m");
    expect(more.getAttribute("aria-expanded")).toBe("false");
    expect(view.queryByRole("dialog") === null).toBe(true);

    fireEvent.click(more);
    const reopened = view.getByRole("dialog", { name: "More intervals" });
    const reopenedGroup = within(reopened).getByRole("radiogroup", { name: "More intervals" });
    expect(
      (within(reopenedGroup).getByRole("radio", { name: "5m" }) as HTMLInputElement).checked,
    ).toBe(true);
    expect(
      reopenedGroup.querySelectorAll<HTMLInputElement>('input[type="radio"]:checked'),
    ).toHaveLength(1);
    expect(reopenedGroup.querySelector('[data-slot="choice-card-check"]')).toBeNull();
    expect(within(reopenedGroup).queryByRole("radio", { name: "More" })).toBeNull();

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
    expect(toolbar().getByRole("group", { name: "Chart interval" })).toBeDefined();
    expect(toolbar().getByRole("button", { name: "4h" })).toBeDefined();
    expect(toolbar().getByRole("button", { name: "Volume" })).toBeDefined();
    expectSingleRuntime();
    const rootControls = controlSignature();

    view.rerender(harnessElement({ height: "focus" }));

    expect(host().dataset.chartMode).toBe("detail");
    expect(host().dataset.chartHeight).toBe("focus");
    expect(toolbar().getByRole("button", { name: "4h" })).toBeDefined();
    expect(toolbar().getByRole("button", { name: "Volume" })).toBeDefined();
    expect(toolbar().queryByRole("button", { name: "MA" })).toBeNull();
    for (const name of [/alerts/i, /indicators/i, /refresh/i, /fullscreen/i]) {
      expect(toolbar().queryByRole("button", { name })).toBeNull();
    }
    expect(toolbar().queryByRole("group", { name: "Chart display" })).toBeDefined();
    expect(required("[data-mobile-chart-toolbar]").querySelector(".ms-auto") === null).toBe(true);
    expect(controlSignature()).toEqual(rootControls);
    expect(document.querySelectorAll("[data-mobile-chart]").length).toBe(1);
    expectSingleRuntime();

    view.rerender(harnessElement({ mode: "root" }));

    expect(host().dataset.chartMode).toBe("root");
    expectSingleRuntime();
  });
});

describe("mobile chart indicators", () => {
  const openIndicatorSheet = async (): Promise<HTMLElement> =>
    waitFor(() => {
      const element = document.querySelector<HTMLElement>(
        '[data-presentation="sheet"][data-detent="large"]',
      );
      if (element === null) throw new Error("missing indicator sheet");
      return element;
    });

  test("opens one tab level with search and an empty state", async () => {
    renderHarness({ mode: "detail", indicatorSheetOpen: true });

    const sheet = await openIndicatorSheet();
    expect(document.querySelector('[data-layout="workspace"]') === null).toBe(true);

    const scoped = within(sheet);
    expect(scoped.getByRole("heading", { name: "Indicators" })).toBeDefined();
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
    renderHarness({ mode: "detail", indicatorSheetOpen: true });

    const sheet = await openIndicatorSheet();
    const scoped = within(sheet);
    fireEvent.click(scoped.getByRole("button", { name: /^overlays/i }));

    const rowName = new RegExp(`^${escapeRegExp(ADD_CONFIG.name)}`);
    expect(scoped.getByRole("button", { name: rowName })).toBeDefined();

    fireEvent.click(scoped.getByRole("button", { name: `Add ${ADD_CONFIG.name}` }));
    expect(indicatorState).toHaveLength(1);
    expect(scoped.getByRole("button", { name: `Remove ${ADD_CONFIG.name}` })).toBeDefined();
    expect(scoped.getByRole("button", { name: /^active/i }).textContent).toContain("1");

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
    renderHarness({ mode: "detail", indicatorSheetOpen: true });

    const sheet = await openIndicatorSheet();
    const scoped = within(sheet);

    fireEvent.click(
      scoped.getByRole("button", { name: new RegExp(`^${escapeRegExp(SEED_CONFIG.name)}`) }),
    );
    expect(scoped.getAllByRole("heading", { name: SEED_CONFIG.name }).length).toBe(1);
    expect(scoped.getAllByText(/^\d+ active$/).length).toBe(1);

    const header = sheet.querySelector<HTMLElement>("[data-sheet-header]")!;
    const back = within(header).getByRole("button", { name: "Back to indicators" });
    expect(
      within(sheet.querySelector<HTMLElement>("[data-sheet-body]")!).queryByRole("button", {
        name: /back to indicators/i,
      }),
    ).toBeNull();

    expect(scoped.getByRole("button", { name: /^update$/i })).toBeDefined();
    expect(scoped.getByRole("button", { name: /^delete$/i })).toBeDefined();
    expect(sheet.querySelector("[data-indicator-tabs]") === null).toBe(true);

    const settings = sheet.querySelector<HTMLElement>("[data-indicator-settings]");
    expect(settings).not.toBeNull();
    const deleteButton = scoped.getByRole("button", { name: /^delete$/i });
    const updateButton = scoped.getByRole("button", { name: /^update$/i });
    const footer = deleteButton.parentElement!;
    expect(footer).toBe(updateButton.parentElement!);

    fireEvent.click(back);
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
    expect(
      sheet
        .querySelector<HTMLInputElement>('[data-indicator-settings] input[type="number"]')
        ?.getAttribute("class") ?? "",
    ).toContain("w-14");
    fireEvent.click(scoped.getByRole("button", { name: /^add$/i }));
    expect(indicatorState).toHaveLength(2);
    expectSingleRuntime();
  });

  test("filters the category with search and clears back to the full list", async () => {
    seedActive = [makeActive(SEED_CONFIG)];
    renderHarness({ mode: "detail", indicatorSheetOpen: true });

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

  test("keeps the closed indicator sheet off the modal data hook until open", async () => {
    const realUseIndicatorModalData = indicatorModalDataModule.useIndicatorModalData;
    let dataCalls = 0;
    const scope = stubModule(indicatorModalDataModule, () => ({
      useIndicatorModalData: (args: Parameters<typeof realUseIndicatorModalData>[0]) => {
        dataCalls += 1;
        return realUseIndicatorModalData(args);
      },
    }));

    try {
      const view = renderHarness({ mode: "detail" });
      view.rerender(harnessElement({ mode: "detail", hidden: true }));
      expect(dataCalls).toBe(0);
      expect(document.querySelector("[data-indicator-list]") === null).toBe(true);

      view.rerender(harnessElement({ mode: "detail", indicatorSheetOpen: true }));
      const sheet = await openIndicatorSheet();
      expect(dataCalls).toBeGreaterThan(0);
      expect(within(sheet).queryByRole("listitem") === null).toBe(true);

      const callsBeforeClose = dataCalls;
      view.rerender(harnessElement({ mode: "detail", indicatorSheetOpen: false }));
      view.rerender(harnessElement({ mode: "detail", indicatorSheetOpen: false, hidden: true }));
      expect(dataCalls).toBe(callsBeforeClose);
      expect(document.querySelector("[data-indicator-list]") === null).toBe(true);
    } finally {
      scope.restore();
    }
  });
});

describe("mobile chart indicator surface", () => {
  test("keeps the floating indicator legend off the mobile plot while desktop keeps it", () => {
    seedActive = [makeActive(SEED_CONFIG)];
    const mobile = renderHarness({ mode: "detail" });

    const mobileLegend = required("[data-mobile-chart]").querySelector("[data-indicator-legend]");
    expect(mobileLegend).not.toBeNull();
    expect(mobileLegend?.textContent?.trim().length).toBeGreaterThan(0);
    expect(mobileLegend?.closest("[data-mobile-chart]")).toBe(required("[data-mobile-chart]"));
    expectSingleRuntime();
    mobile.unmount();

    const desktop = renderDom(sharedCanvas(true, [makeActive(SEED_CONFIG)]));
    const desktopLegend = desktop.container.querySelector("[data-indicator-legend]");
    expect(desktopLegend === null).toBe(false);
    expect(desktopLegend?.textContent?.trim().length).toBeGreaterThan(0);
    expect(desktopLegend?.closest("[data-mobile-chart]") === null).toBe(true);
    desktop.unmount();
  });
});

describe("mobile chart tap-to-inspect", () => {
  test("selects the tapped candle without opening an alert sheet", () => {
    const view = renderHarness({ mode: "detail" });

    expect(Object.hasOwn(host().dataset, "tapInspect")).toBe(true);
    expect(typeof engineParams?.onPriceClick).toBe("function");
    expect(host().querySelector('[data-role="overlay"]') === null).toBe(true);

    act(() => {
      engineParams?.onPriceClick?.(TAPPED_PRICE);
    });

    expect(host().querySelector('[data-role="overlay"]') === null).toBe(true);
    expect(document.querySelector("[data-presentation]") === null).toBe(true);
    expect(view.container.querySelectorAll("[data-mobile-chart]").length).toBe(1);
    expectSingleRuntime();
  });
});

describe("chart OHLC presentation", () => {
  test("keeps the shared capsule by default and drops it when the mobile host opts out", () => {
    const capsule = '[data-role="control"][data-shape="capsule"]';
    const shared = renderDom(sharedCanvas());
    expect(shared.container.querySelector(capsule) === null).toBe(false);
    shared.unmount();

    const optedOut = renderDom(sharedCanvas(false));
    expect(optedOut.container.querySelector(capsule) === null).toBe(true);
    optedOut.unmount();
  });
});

describe("mobile chart root tap", () => {
  test("keeps a tap on the root plot local: the panel exposes no detail push", () => {
    renderHarness();
    const surface = required("[data-chart-tap-surface]");

    expect(host().dataset.chartMode).toBe("root");
    fireEvent.pointerDown(surface, { pointerId: 1, button: 0, clientX: 120, clientY: 140 });
    fireEvent.pointerUp(surface, { pointerId: 1, button: 0, clientX: 120, clientY: 140 });

    expect(host().dataset.chartMode).toBe("root");
    expect(document.querySelectorAll("[data-mobile-chart]").length).toBe(1);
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
      expect(host().querySelector("[data-indicator-legend]") === null).toBe(false);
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

  test("keeps the closed indicator modal body off the modal data hook until open", async () => {
    const realUseIndicatorModalData = indicatorModalDataModule.useIndicatorModalData;
    let dataCalls = 0;
    const scope = stubModule(indicatorModalDataModule, () => ({
      useIndicatorModalData: (args: Parameters<typeof realUseIndicatorModalData>[0]) => {
        dataCalls += 1;
        return realUseIndicatorModalData(args);
      },
    }));

    try {
      const element = (open: boolean) => (
        <IndicatorModal
          activeIndicators={[]}
          onAddIndicator={noop}
          onRemoveIndicator={noop}
          open={open}
          onOpenChange={noop}
        />
      );
      const view = renderDom(element(false));
      expect(dataCalls).toBe(0);
      expect(document.querySelector("[data-indicator-explorer]") === null).toBe(true);

      view.rerender(element(true));
      await waitFor(() =>
        within(document.body).getByRole("dialog", { name: "Indicator Settings" }),
      );
      expect(dataCalls).toBeGreaterThan(0);

      const callsBeforeClose = dataCalls;
      view.rerender(element(false));
      view.rerender(element(false));
      expect(dataCalls).toBe(callsBeforeClose);
    } finally {
      scope.restore();
    }
  });

  test("windows the long oscillator explorer and reveals more on scroll", async () => {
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
    expect(dialog.querySelectorAll("[data-indicator-row]").length).toBe(0);

    fireEvent.click(within(dialog).getByRole("button", { name: /^oscillators/i }));
    await waitFor(() => {
      expect(dialog.querySelectorAll("[data-indicator-row]").length).toBe(16);
    });

    const oscillatorCount = AVAILABLE_INDICATORS.filter(
      (indicator) => !indicator.overlayOnPrice,
    ).length;
    expect(oscillatorCount).toBeGreaterThan(16);

    const list = dialog.querySelector<HTMLElement>("[data-indicator-explorer-list]");
    expect(list).not.toBeNull();
    fireEvent.scroll(list!);
    await waitFor(() => {
      expect(dialog.querySelectorAll("[data-indicator-row]").length).toBeGreaterThan(16);
    });
  });

  test("the default indicator config keeps one footer for delete and update", () => {
    const view = renderDom(
      <IndicatorConfigPanel
        indicator={SEED_CONFIG}
        activeIndicators={[makeActive(SEED_CONFIG)]}
        onApply={noop}
        onRemoveInstance={noop}
      />,
    );

    const deleteButton = view.getByRole("button", { name: /^delete$/i });
    const updateButton = view.getByRole("button", { name: /^update$/i });
    const footer = deleteButton.parentElement!;
    expect(footer).toBe(updateButton.parentElement!);
  });
});

beforeEach(() => {
  engineParams = null;
  engineMounts = 0;
  feedSubscriptions = 0;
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
