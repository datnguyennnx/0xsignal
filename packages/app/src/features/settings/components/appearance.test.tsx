/// <reference types="bun-types" />
import { afterEach, beforeEach, describe, expect, test } from "bun:test";

import { cleanup, renderDom } from "../../../../test/render";
import { THEME_CHOICES } from "@/features/settings/settings-definitions";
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
  test("renders one card per shared theme choice", () => {
    const markup = renderThemeCards();

    expect(markup.match(/data-theme-card=/g) ?? []).toHaveLength(THEME_CHOICES.length);
    for (const choice of THEME_CHOICES) {
      expect(cardTag(markup, choice.value)).not.toBe("");
      expect(markup).toContain(choice.label);
    }
  });

  test("previews expose both light and dark tones", () => {
    const markup = renderThemeCards();

    expect(markup).toContain('data-preview-tone="light"');
    expect(markup).toContain('data-preview-tone="dark"');
  });

  test("system card splits the two fixed previews without a divider", () => {
    const markup = renderThemeCards();
    const system = cardTag(markup, "system");

    expect(system).not.toBe("");
    expect(markup.match(/data-preview-tone="light"/g) ?? []).toHaveLength(2);
    expect(markup.match(/data-preview-tone="dark"/g) ?? []).toHaveLength(2);
  });

  test("renders one header, panel and row block per preview", () => {
    const markup = renderThemeCards();

    expect(markup.match(/data-preview-block="header"/g) ?? []).toHaveLength(4);
    expect(markup.match(/data-preview-block="panel"/g) ?? []).toHaveLength(4);
    expect(markup.match(/data-preview-block="row"/g) ?? []).toHaveLength(8);
  });

  test("marks only the active theme card selected", () => {
    useAppStore.setState({ theme: "light" });
    const markup = renderThemeCards();
    const light = cardTag(markup, "light");
    const dark = cardTag(markup, "dark");

    expect(light).toContain('data-selected="true"');
    expect(dark).not.toContain('data-selected="true"');
  });
});
