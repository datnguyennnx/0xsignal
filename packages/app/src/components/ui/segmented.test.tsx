/// <reference types="bun-types" />
import { afterEach, describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { cleanup, renderDom, renderMarkup } from "../../../test/render";
import { ChartHeader } from "../../features/chart/components/chart-header";
import { Segmented, type SegmentedOption } from "./segmented";

const OPTIONS: readonly SegmentedOption<"one" | "two">[] = [
  { value: "one", label: "One" },
  { value: "two", label: "Two" },
];

const SRC = fileURLToPath(new URL("../../", import.meta.url));

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === "node_modules") return [];
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    if (!/\.(ts|tsx)$/.test(entry.name)) return [];
    if (/\.(test|spec)\.(ts|tsx)$/.test(entry.name)) return [];
    return [path];
  });
}

const sources = sourceFiles(SRC).map((path) => ({ path, text: readFileSync(path, "utf8") }));

afterEach(() => {
  cleanup();
});

describe("segmented indicator", () => {
  test("mounts the indicator only after the group can be measured", () => {
    const markup = renderMarkup(
      <Segmented options={OPTIONS} value="one" onValueChange={() => {}} aria-label="View" />,
    );

    expect(markup).not.toContain("segmented-indicator");

    const view = renderDom(
      <Segmented options={OPTIONS} value="one" onValueChange={() => {}} aria-label="View" />,
    );

    const indicator = view.container.querySelector('[data-slot="segmented-indicator"]');
    expect(indicator).not.toBeNull();
    expect(indicator?.parentElement?.dataset.slot).toBe("segmented");
  });

  test("keeps one indicator owner in the component tree", () => {
    const owners = sources.filter((file) => file.text.includes('data-slot="segmented-indicator"'));
    expect(owners).toHaveLength(1);

    const view = renderDom(
      <Segmented options={OPTIONS} value="two" onValueChange={() => {}} aria-label="View" />,
    );

    expect(view.container.querySelectorAll('[data-slot="segmented-indicator"]')).toHaveLength(1);
  });

  test("drives the chart interval from the shared segmented control", () => {
    const markup = renderMarkup(<ChartHeader interval="1h" onIntervalChange={() => {}} />);
    expect(markup).toContain('role="radiogroup"');
    expect(markup).toContain('aria-label="Chart interval"');

    const source = readFileSync(
      new URL("../../features/chart/components/chart-header.tsx", import.meta.url),
      "utf8",
    );
    expect(source).toContain('from "@/components/ui/segmented"');
    expect(source).toContain("<Segmented");
    expect(source).not.toContain('data-group="segmented"');
  });
});
