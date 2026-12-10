/// <reference types="bun-types" />
import { afterAll, afterEach, describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { createElement } from "react";
import { MemoryRouter } from "react-router";

import { cleanup, fireEvent, renderDom } from "../../../../test/render";
import { captureGlobals, stubModule } from "../../../../test/isolate";

import * as portfolioDataModule from "../hooks/use-portfolio-data";
import * as sidePanelModule from "@/components/app-side-panel-context";

const restoreGlobals = captureGlobals(["window", "document", "navigator"]);

// Other suites in this Bun process delete the DOM globals without restoring
// them, so reinstall a window when this file runs after one of them.
if (!("document" in globalThis)) {
  const window = new Window({ url: "http://localhost/" });
  for (const [name, value] of [
    ["window", window],
    ["document", window.document],
    ["navigator", window.navigator],
  ] as const) {
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  }
}

const POSITION = {
  coin: "xyz:TSLA",
  szi: "10",
  entryPx: "24000",
  positionValue: "25000",
  liquidationPx: null,
  marginUsed: "1000",
  unrealizedPnl: "1000",
  returnOnEquity: "0.1",
  cumFunding: { sinceOpen: "0" },
  leverage: { type: "cross", value: 10 },
};

const portfolioData = stubModule(portfolioDataModule, () => ({
  useWhaleClearinghouseState: () => ({
    data: { assetPositions: [{ position: POSITION }] },
    isLoading: false,
    isError: false,
    refetch: () => {},
  }),
}));

const openedCoins: string[] = [];
const sidePanel = stubModule(sidePanelModule, () => ({
  useOpenCoin: () => (coin: string) => {
    openedCoins.push(coin);
  },
}));

const { WhaleAccountPositions } = await import("./whale-account-positions");

function renderPositions() {
  return renderDom(
    createElement(MemoryRouter, null, createElement(WhaleAccountPositions, { address: "0xwhale" })),
  );
}

afterEach(() => {
  openedCoins.length = 0;
  cleanup();
});
afterAll(() => {
  portfolioData.restore();
  sidePanel.restore();
  restoreGlobals();
});

describe("WhaleAccountPositions asset cell", () => {
  if (typeof document === "undefined") {
    test("fails loudly because the DOM is missing", () => {
      throw new Error(
        "WhaleAccountPositions tests need a DOM; test/setup did not install happy-dom. Fail instead of skipping.",
      );
    });
    return;
  }

  test("opens the coin panel with the raw coin when the asset button is clicked", () => {
    const view = renderPositions();

    const button = view.container.querySelector("button");
    expect(button).not.toBeNull();
    fireEvent.click(button as HTMLButtonElement);

    expect(openedCoins).toEqual(["xyz:TSLA"]);
  });
});
