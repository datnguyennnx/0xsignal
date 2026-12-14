/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { renderMarkup } from "../../../../test/render";
import { AdjustLeveragePanel } from "./adjust-leverage-panel";

const tagOf = (html: string, slot: string): string => {
  const at = html.indexOf(`data-slot="${slot}"`);
  if (at === -1) return "";
  const start = html.lastIndexOf("<", at);
  const end = html.indexOf(">", at);
  return html.slice(start, end + 1);
};

const classOf = (html: string, slot: string): string =>
  /class="([^"]*)"/.exec(tagOf(html, slot))?.[1] ?? "";

const attrOf = (html: string, slot: string, name: string): string =>
  new RegExp(`${name}="([^"]*)"`).exec(tagOf(html, slot))?.[1] ?? "";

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

const PANEL = readFileSync(new URL("./adjust-leverage-panel.tsx", import.meta.url), "utf8");
const MODAL = readFileSync(new URL("./adjust-leverage-modal.tsx", import.meta.url), "utf8");
const DIALOG = readFileSync(new URL("../../../components/ui/dialog.tsx", import.meta.url), "utf8");
const BUTTON = readFileSync(new URL("../../../components/ui/button.tsx", import.meta.url), "utf8");
const MATERIAL = readFileSync(new URL("../../../styles/material.css", import.meta.url), "utf8");
const UTILITIES = readFileSync(new URL("../../../styles/utilities.css", import.meta.url), "utf8");

const PAINT_CLASS = /(?:^|\s)(?:border-|ring-|bg-|outline\b|shadow-\[)/;

describe("adjust leverage composition", () => {
  const html = renderPanel();

  test("drops the fake Current row and every duplicated value", () => {
    expect(html).not.toContain("Current");
    expect(html).not.toContain("leverage-current-row");
    expect(PANEL).not.toContain("currentLeverage");
    expect(PANEL).not.toContain("isCross");
  });

  test("one field block owns the label row, input, slider, ticks and hint", () => {
    expect(html.match(/data-slot="leverage-field"/g)).toHaveLength(1);
    expect(html).not.toContain("leverage-input-row");
    expect(html).not.toContain("leverage-control-block");

    const field = blockBetween(html, 'data-slot="leverage-field"', 'data-slot="leverage-risk"');
    expect(field.indexOf('data-slot="leverage-label-row"')).toBeGreaterThan(-1);
    expect(field.indexOf('data-slot="input"')).toBeGreaterThan(
      field.indexOf('data-slot="leverage-label-row"'),
    );
    expect(field.indexOf('data-slot="slider"')).toBeGreaterThan(field.indexOf('data-slot="input"'));
    expect(field.indexOf('data-slot="leverage-ticks"')).toBeGreaterThan(
      field.indexOf('data-slot="slider"'),
    );
    expect(field.indexOf('data-slot="leverage-hint"')).toBeGreaterThan(
      field.indexOf('data-slot="leverage-ticks"'),
    );
  });

  test("the field row and its input stay one surface, the input paints nothing", () => {
    expect(attrOf(html, "leverage-field", "data-role")).toBe("control");
    expect(attrOf(html, "leverage-field", "data-light")).toBe("true");
    expect(attrOf(html, "leverage-field", "data-material")).toBe("");
    expect(classOf(html, "leverage-field")).not.toMatch(PAINT_CLASS);
    expect(attrOf(html, "input", "data-role")).toBe("well");
    expect(PANEL).not.toContain("[--surface-fill:transparent]");
    expect(MATERIAL).toMatch(
      /\[data-role="control"\] :is\(\[data-slot="input"\], \[data-slot="native-select"\]\) \{[^}]*--surface-fill: transparent;[^}]*--surface-light: none;[^}]*--content-occlusion: 0 0 transparent;[^}]*background-image: none;[^}]*box-shadow: none;/,
    );
  });

  test("the value and its suffix read as one field", () => {
    expect(html).toMatch(/>Leverage<\/label>/);
    expect(html.indexOf(">x</span>")).toBeGreaterThan(html.indexOf('data-slot="input"'));
  });

  test("the risk note is one compact line, not a glass section", () => {
    const risk = classOf(html, "leverage-risk");
    expect(risk).toContain("text-semantic-danger-text");
    expect(risk).not.toMatch(PAINT_CLASS);
    expect(PANEL).toContain("AlertNote");
    expect(PANEL).not.toMatch(/<Alert\s/);
    expect(html).toContain("Higher leverage increases the risk of liquidation.");
  });
});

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

describe("modal reads header, field, note, action", () => {
  test("the description carries market, mode and the live value, delta only when changed", () => {
    expect(MODAL).toContain("currently ${currentLeverage}x");
    expect(MODAL).toContain("${currentLeverage}x → ${leverage}x");
    expect(MODAL).toContain('{isCross ? "Cross" : "Isolated"}');
    expect(MODAL).not.toContain("Maximum leverage is");
  });

  test("the single action is the filled primary, disabled when nothing changes", () => {
    expect(MODAL).toContain('variant="cta"');
    expect(MODAL).toContain("disabled={isPending || unchanged}");
    expect(MODAL).toContain("aria-describedby={unchanged ? reasonId : undefined}");
    expect(MODAL).toContain("Leverage is already {currentLeverage}x.");
    expect(MODAL).toContain("Set ${leverage}× leverage");
    expect(BUTTON).toMatch(/cta: "bg-primary text-primary-foreground/);
  });

  test("the header row keeps the title in flow", () => {
    expect(MODAL).toContain("<DialogTitleRow>");
    expect(MODAL).not.toContain("DialogCloseButton");
    expect(DIALOG).not.toContain("DialogCloseButton");
  });

  test("opening focuses the surface, never the first input", () => {
    expect(DIALOG).toContain("initialFocus={popupRef}");
    expect(DIALOG).toContain("tabIndex={-1}");
    expect(DIALOG).toContain("const popupRef = React.useRef<HTMLDivElement | null>(null);");
    expect(DIALOG).not.toContain("autoFocus");
    expect(PANEL).not.toContain("autoFocus");
    expect(MODAL).not.toContain("autoFocus");
    expect(UTILITIES).toMatch(
      /\[data-slot="dialog-content"\]:focus-visible \{\s*box-shadow: revert-layer;/,
    );
    expect(UTILITIES).not.toMatch(/\[data-slot="dialog-content"\]:focus-visible \{[^}]*scale/);
  });
});
