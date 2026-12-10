/// <reference types="bun-types" />
import { afterEach, beforeEach, describe, expect, test } from "bun:test";

import { cleanup, renderDom } from "../../../../test/render";
import { useAppStore } from "@/stores/use-app-store";

import { ThemeCards } from "./theme-cards";

function renderThemeCards(): string {
  return renderDom(<ThemeCards />).container.innerHTML;
}

function cardTag(markup: string, value: string): string {
  return new RegExp(`<div[^>]*data-theme-card="${value}"[^>]*>`).exec(markup)?.[0] ?? "";
}

beforeEach(() => {
  useAppStore.setState({ theme: "dark", systemTheme: "dark" });
});

afterEach(() => {
  cleanup();
});

describe("theme cards", () => {
  test("previews use fixed light and dark surfaces, not the current theme tokens", () => {
    const markup = renderThemeCards();

    expect(markup).toContain('data-preview-tone="light"');
    expect(markup).toContain('data-preview-tone="dark"');
    expect(markup).toContain("bg-white");
    expect(markup).toContain("bg-neutral-900");
    expect(markup).toContain("bg-neutral-300");
    expect(markup).toContain("bg-neutral-600");
    expect(markup).not.toContain("bg-card");
    expect(markup).not.toContain("bg-background");
    expect(markup).not.toContain("bg-foreground");
    expect(markup).toContain("aspect-[16/10]");
  });

  test("system card splits the two fixed previews without a divider", () => {
    const markup = renderThemeCards();
    const system = cardTag(markup, "system");

    expect(system).not.toBe("");
    expect(markup.match(/data-preview-tone="light"/g) ?? []).toHaveLength(2);
    expect(markup.match(/data-preview-tone="dark"/g) ?? []).toHaveLength(2);
    expect(markup).not.toContain("border-r border-neutral-500");
  });

  test("the card row caps its track and keeps each preview filled", () => {
    const markup = renderThemeCards();

    expect(markup).toContain("max-w-(--theme-card-max)");
    expect(markup).toContain("grid-cols-3");
    expect(markup).toContain("aspect-[16/10]");

    expect(markup.match(/data-preview-block="header"/g) ?? []).toHaveLength(4);
    expect(markup.match(/data-preview-block="panel"/g) ?? []).toHaveLength(4);
    expect(markup.match(/data-preview-block="row"/g) ?? []).toHaveLength(8);
  });

  test("the selected card lifts with the selected shadow, not a fill or rim edge", () => {
    useAppStore.setState({ theme: "light" });
    const markup = renderThemeCards();
    const light = cardTag(markup, "light");
    const dark = cardTag(markup, "dark");

    expect(light).toContain('data-selected="true"');
    expect(light).toContain("shadow-(--selected-shadow)");
    expect(light).not.toContain("bg-(--option-card-active-bg)");
    expect(light).not.toContain("var(--material-rim-top)");
    expect(light).not.toContain("border-info");
    expect(dark).not.toContain('data-selected="true"');
  });
});
