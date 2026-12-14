/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), "utf8");

const dialog = read("./ui/dialog.tsx");
const indicatorModal = read("../features/chart/components/indicator-modal.tsx");
const utilities = read("../styles/utilities.css");
const material = read("../styles/material.css");
const materialTokens = read("../styles/tokens.material.css");

const alertDialog = read("../features/alerts/components/alert-sheet-dialog.tsx");
const connectWallet = read("./connect-wallet-dialog.tsx");
const marginMode = read("../features/trade/components/margin-mode-modal.tsx");
const leverageModal = read("../features/trade/components/adjust-leverage-modal.tsx");
const leveragePanel = read("../features/trade/components/adjust-leverage-panel.tsx");

type Layout = "form" | "dialog" | "split" | "workspace";

interface Modal {
  readonly name: string;
  readonly source: string;
  readonly layout: Layout;
}

const MODALS: readonly Modal[] = [
  {
    name: "alert",
    source: alertDialog,
    layout: "form",
  },
  {
    name: "connect wallet",
    source: connectWallet,
    layout: "split",
  },
  {
    name: "margin mode",
    source: marginMode,
    layout: "dialog",
  },
  {
    name: "adjust leverage",
    source: leverageModal,
    layout: "form",
  },
];

const CONTENT_LAYOUTS: readonly { name: string; source: string; layout: Layout }[] = [
  ...MODALS.map((modal) => ({ name: modal.name, source: modal.source, layout: modal.layout })),
  { name: "indicator", source: indicatorModal, layout: "workspace" },
];

function tags(source: string, name: string): string[] {
  return [...source.matchAll(new RegExp(`<${name}\\b[^>]*>`, "g"))].map((match) => match[0]);
}

const DIALOG_SOURCES = [alertDialog, connectWallet, marginMode, leverageModal];

describe("one glass frame for every dialog", () => {
  test("the frame resolves one role for every layout", () => {
    expect(dialog).toContain('surfaceAttrs({ role: "overlay" })');
    expect(dialog).not.toContain('layout === "workspace" ? "page"');
    expect(dialog).toContain("layout: DialogLayoutName;");
  });

  test("the dialog fill stays translucent, at the design weight", () => {
    const fill =
      /--dialog-surface-fill:\s*color-mix\(in srgb, var\(--surface-base\) (\d+)%, transparent\)/.exec(
        materialTokens,
      );
    expect(fill).not.toBeNull();
    const alpha = Number(fill?.[1]);
    expect(alpha).toBeGreaterThanOrEqual(80);
    expect(alpha).toBeLessThan(100);
  });

  test("every dialog gets the same backdrop and edge stack", () => {
    expect(material).toMatch(
      /\[data-slot="dialog-content"\]\s*{\s*--surface-fill:\s*var\(--dialog-surface-fill\);/,
    );
    expect(materialTokens).toContain("--material-thick-backdrop: var(--material-backdrop);");
    expect(materialTokens).toMatch(
      /--material-backdrop:\s*blur\(calc\(var\(--material-blur\) \* var\(--material-blur-k, 1\)\)\)\s*saturate\(var\(--material-saturate\)\);/,
    );
    expect(materialTokens).toContain("--material-blur: 24px;");
    expect(materialTokens).toContain("--material-saturate: 1.4;");
    expect(materialTokens).toContain("--material-thick-edge: var(--material-occlusion);");
    expect(materialTokens).toContain("--material-specular-top:");
    expect(materialTokens).toContain("--material-specular-bottom:");
    expect(materialTokens).toContain("--material-rim-fill:");
    expect(material).toMatch(/\[data-role="overlay"\]\s*{[^}]*--material-blur-k:\s*1\.5/);
  });

  test("a nested overlay flattens to opaque instead of stacking a second glass", () => {
    expect(material).toMatch(
      /\[data-role="overlay"\]\[data-stack="material"\],\s*\[data-role="overlay"\] \[data-role="overlay"\] \{/,
    );
  });

  test("no dialog paints its own material or glass", () => {
    for (const modal of CONTENT_LAYOUTS) {
      for (const content of tags(modal.source, "DialogContent")) {
        expect(content).not.toContain("data-material=");
        expect(content).not.toContain("data-glass=");
        expect(content).not.toContain("data-role=");
        expect(content).not.toMatch(/(?:^|\s)(?:bg|shadow|border|ring)-/);
      }
    }
  });
});

describe("every dialog closes in flow and opens unfocused", () => {
  test("no dialog renders a floating close; the title row carries the header", () => {
    for (const modal of MODALS) {
      for (const content of tags(modal.source, "DialogContent")) {
        expect(content).not.toContain("showCloseButton");
        expect(content).not.toContain("initialFocus");
      }
    }

    for (const source of DIALOG_SOURCES) {
      expect(source).toContain("<DialogTitleRow>");
      expect(source).not.toContain("DialogCloseButton");
    }
    expect(dialog).not.toContain("DialogCloseButton");
  });

  test("no dialog opts a field into open focus", () => {
    for (const source of [...DIALOG_SOURCES, leveragePanel]) {
      expect(source).not.toContain("autoFocus");
    }
    expect(dialog).toContain("initialFocus={popupRef}");
    expect(dialog).toContain("tabIndex={-1}");
    expect(utilities).toMatch(
      /\[data-slot="dialog-content"\]:focus-visible \{[^}]*box-shadow: revert-layer;/,
    );
    expect(utilities).not.toMatch(/\[data-slot="dialog-content"\]:focus-visible \{[^}]*scale/);
  });
});
