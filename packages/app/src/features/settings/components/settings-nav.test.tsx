/// <reference types="bun-types" />
import { afterEach, describe, expect, test } from "bun:test";
import { MemoryRouter } from "react-router";

import { Tabs } from "@/components/ui/tabs";
import { SettingsPage } from "@/pages/settings";

import { cleanup, renderDom, renderMarkup } from "../../../../test/render";

import { SETTINGS_NAV_ITEMS } from "./settings-nav-model";
import { SettingsNav } from "./settings-nav";

function renderNavMarkup(): string {
  return renderMarkup(
    <Tabs value="interface" orientation="vertical">
      <SettingsNav />
    </Tabs>,
  );
}

function tabTags(markup: string): string[] {
  return markup.match(/<[a-z]+[^>]*data-slot="tabs-trigger"[^>]*>/g) ?? [];
}

function classStringOf(tag: string): string {
  return /class="([^"]*)"/.exec(tag)?.[1] ?? "";
}

function classesOf(tag: string): string[] {
  return classStringOf(tag).split(/\s+/).filter(Boolean);
}

function listTags(markup: string): string[] {
  return markup.match(/<[a-z]+[^>]*data-slot="tabs-list"[^>]*>/g) ?? [];
}

afterEach(() => {
  cleanup();
});

describe("settings nav", () => {
  test("lists exactly one section, Interface", () => {
    expect(SETTINGS_NAV_ITEMS).toEqual([{ value: "interface", label: "Interface" }]);

    const markup = renderNavMarkup();
    expect(tabTags(markup)).toHaveLength(1);
    expect(markup).toContain(">Interface<");
  });

  test("nav items are plain text: no icon, no chevron, no empty icon slot", () => {
    const markup = renderNavMarkup();

    expect(markup.match(/<svg/g) ?? []).toHaveLength(0);
    expect(markup).not.toContain("lucide");

    const inner = Array.from(
      markup.matchAll(/<button[^>]*data-slot="tabs-trigger"[^>]*>([\s\S]*?)<\/button>/g),
      (match) => match[1] ?? "",
    );
    expect(inner).toHaveLength(SETTINGS_NAV_ITEMS.length);
    for (const [index, content] of inner.entries()) {
      expect(content).not.toContain("<svg");
      expect(content).not.toContain("aria-hidden");
      expect(content).toContain(`>${SETTINGS_NAV_ITEMS[index]!.label}<`);
    }

    expect(SETTINGS_NAV_ITEMS.every((item) => !("icon" in item))).toBe(true);
  });

  test("nav list is the rail variant, not the well surface", () => {
    const lists = listTags(renderNavMarkup());
    expect(lists).toHaveLength(1);

    expect(lists[0]).toContain('data-variant="rail"');
    expect(lists[0]).not.toContain("data-role=");
    expect(lists[0]).not.toContain("data-material=");
  });

  test("every trigger keeps the active tint", () => {
    const tags = tabTags(renderNavMarkup());
    expect(tags.length).toBeGreaterThan(0);

    for (const tag of tags) {
      expect(classesOf(tag)).toContain("data-active:bg-(--option-card-active-bg)");
    }
  });

  test("active row is filled and moss-inked, with no side bar", () => {
    const tags = tabTags(renderNavMarkup());
    expect(tags.length).toBeGreaterThan(0);

    expect(tags[0]).toContain('aria-selected="true"');
    for (const tag of tags) {
      const classes = classesOf(tag);
      expect(classes).toContain("data-active:text-(--selected-ink)");
      expect(classes).toContain("data-active:bg-(--option-card-active-bg)");
      expect(classes).not.toContain("data-active:border-l-(--selected-ink)");
      expect(classes.some((name) => name.startsWith("border-l"))).toBe(false);
      expect(classes).not.toContain("data-active:text-info");
    }
  });

  test("settings page shows one Interface item and renders its pane for any tab", () => {
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      writable: true,
      value: 1280,
    });
    const view = renderDom(
      <MemoryRouter initialEntries={["/settings?tab=appearance"]}>
        <SettingsPage />
      </MemoryRouter>,
    );

    const triggers = view.container.querySelectorAll('[data-slot="tabs-trigger"]');
    expect(triggers).toHaveLength(1);
    expect(triggers[0]?.textContent).toBe("Interface");
    expect(triggers[0]?.querySelector("svg")).toBeNull();
    expect(view.container.querySelector('[data-slot="interface-settings-header"]')).not.toBeNull();
  });
});
