/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { renderMarkup } from "../../../../test/render";
import { AdjustLeveragePanel } from "./adjust-leverage-panel";

interface PanelOverrides {
  leverage?: number;
  maxLeverage?: number;
  isDecreasingLeverage?: boolean;
}

const renderPanel = (overrides: PanelOverrides = {}): string =>
  renderMarkup(
    <AdjustLeveragePanel
      leverage={overrides.leverage ?? 10}
      maxLeverage={overrides.maxLeverage ?? 50}
      isDecreasingLeverage={overrides.isDecreasingLeverage ?? false}
      onSliderCommit={() => {}}
      onInputChange={() => {}}
    />,
  );

const blockBetween = (html: string, start: string, end: string): string => {
  const from = html.indexOf(start);
  const to = html.indexOf(end, from);
  return from === -1 || to === -1 ? "" : html.slice(from, to);
};

describe("ticks derive from the linear lever scale", () => {
  test("renders five linear quarter marks and drops the 90% crowd", () => {
    const maxHtml = renderPanel({ maxLeverage: 40 });
    const tickBlock = blockBetween(
      maxHtml,
      'data-slot="leverage-ticks"',
      'data-slot="leverage-hint"',
    );
    const labels = [...tickBlock.matchAll(/>(\d+)x</g)].map((match) => Number(match[1]));
    expect(labels).toEqual([1, 10, 20, 30, 40]);
    expect(tickBlock).not.toContain("36x");
    expect(tickBlock).not.toContain("90");
  });

  test("each label sits at its value's linear position on the track", () => {
    const max = 40;
    const maxHtml = renderPanel({ maxLeverage: max });
    const tickBlock = blockBetween(
      maxHtml,
      'data-slot="leverage-ticks"',
      'data-slot="leverage-hint"',
    );
    const positions = [...tickBlock.matchAll(/style="left:([\d.]+)%"/g)].map((match) =>
      Number(match[1]),
    );
    expect(positions).toEqual([10, 20, 30].map((tick) => ((tick - 1) / (max - 1)) * 100));
  });
});
