/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), "utf8");

const dialog = read("./ui/dialog.tsx");
const alert = read("./ui/alert.tsx");
const slider = read("./ui/slider.tsx");
const indicatorModal = read("../features/chart/components/indicator-modal.tsx");
const indicatorCategoryList = read(
  "../features/chart/components/indicator-modal-category-list.tsx",
);
const indicatorExplorer = read("../features/chart/components/indicator-modal-explorer.tsx");
const indicatorConfig = read("../features/chart/components/config-panel.tsx");
const indicatorInsights = read("../features/chart/components/insights-panel.tsx");
const scale = read("../styles/tokens.scale.css");
const utilities = read("../styles/utilities.css");
const material = read("../styles/material.css");
const materialTokens = read("../styles/tokens.material.css");

const alertSheet = read("../features/alerts/components/alert-sheet.tsx");
const alertDialog = read("../features/alerts/components/alert-sheet-dialog.tsx");
const quickAlertFooter = read("../features/alerts/components/quick-alert-footer.tsx");
const fullAlertFooter = read("../features/alerts/components/full-alert-footer.tsx");
const connectWallet = read("./connect-wallet-dialog.tsx");
const connectWalletPanels = read("./connect-wallet-panels.tsx");
const marginMode = read("../features/trade/components/margin-mode-modal.tsx");
const marginOptions = read("../features/trade/components/margin-mode-options.tsx");
const leverageModal = read("../features/trade/components/adjust-leverage-modal.tsx");
const leveragePanel = read("../features/trade/components/adjust-leverage-panel.tsx");

type Layout = "form" | "dialog" | "split" | "workspace";

interface Modal {
  readonly name: string;
  readonly source: string;
  readonly parts: readonly string[];
  readonly dialogs: number;
  readonly footer: boolean;
  readonly layout: Layout;
}

const MODALS: readonly Modal[] = [
  {
    name: "alert",
    source: alertDialog,
    parts: [alertSheet, alertDialog],
    dialogs: 1,
    footer: false,
    layout: "form",
  },
  {
    name: "connect wallet",
    source: connectWallet,
    parts: [connectWallet, connectWalletPanels],
    dialogs: 1,
    footer: false,
    layout: "split",
  },
  {
    name: "margin mode",
    source: marginMode,
    parts: [marginMode, marginOptions],
    dialogs: 1,
    footer: true,
    layout: "dialog",
  },
  {
    name: "adjust leverage",
    source: leverageModal,
    parts: [leverageModal, leveragePanel],
    dialogs: 1,
    footer: true,
    layout: "form",
  },
];

const CONTENT_LAYOUTS: readonly { name: string; source: string; layout: Layout }[] = [
  ...MODALS.map((modal) => ({ name: modal.name, source: modal.source, layout: modal.layout })),
  { name: "indicator", source: indicatorModal, layout: "workspace" },
];

const FRAME_GAP = "gap-(--panel-pad)";

const WIDTH_CLASS = /(?:^|\s)(?:w|min-w|max-w|size)-/;

function tags(source: string, name: string): string[] {
  return [...source.matchAll(new RegExp(`<${name}\\b[^>]*>`, "g"))].map((match) => match[0]);
}

function classNameOf(tag: string): string {
  return /\bclassName="([^"]*)"/.exec(tag)?.[1] ?? "";
}

const SRC_DIR = fileURLToPath(new URL("../", import.meta.url));

function tsxFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) files.push(...tsxFiles(path));
    else if (path.endsWith(".tsx")) files.push(path);
  }
  return files;
}

interface Settings {
  readonly name: string;
  readonly value: string;
}

function matchingBrace(source: string, open: number): number {
  let depth = 0;
  for (let index = open; index < source.length; index += 1) {
    if (source[index] === "{") depth += 1;
    else if (source[index] === "}") {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  throw new Error("unbalanced css block");
}

function declarationsOf(block: string): Settings[] {
  return [...block.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)].flatMap((match) => {
    const name = match[1];
    const value = match[2];
    return name === undefined || value === undefined
      ? []
      : [{ name, value: value.replaceAll(/\s+/g, " ").trim() }];
  });
}

function rootInside(source: string, from: number, to: number): Settings[] {
  const at = source.indexOf(":root {", from);
  if (at === -1 || at > to) throw new Error("missing :root");
  const open = source.indexOf("{", at);
  return declarationsOf(source.slice(open + 1, matchingBrace(source, open)));
}

function splitTop(expr: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < expr.length; index += 1) {
    const char = expr[index] ?? "";
    if (char === "(") depth += 1;
    else if (char === ")") depth -= 1;
    else if (char === "," && depth === 0) {
      parts.push(expr.slice(start, index));
      start = index + 1;
    }
  }
  parts.push(expr.slice(start));
  return parts.map((part) => part.trim()).filter((part) => part.length > 0);
}

function scaleAt(viewport: number): (name: string) => number {
  const vars = new Map<string, string>();
  for (const entry of rootInside(scale, 0, scale.length)) vars.set(entry.name, entry.value);

  const media = /@media\s*\(min-width:\s*(\d+)px\)\s*\{/g;
  let match: RegExpExecArray | null;
  while ((match = media.exec(scale)) !== null) {
    const open = scale.indexOf("{", match.index);
    const close = matchingBrace(scale, open);
    if (Number(match[1]) <= viewport) {
      for (const entry of rootInside(scale, open, close)) vars.set(entry.name, entry.value);
    }
    media.lastIndex = close;
  }

  function evaluate(raw: string | undefined): number {
    if (raw === undefined) throw new Error("missing token");
    const value = raw.trim();
    const variable = /^var\((--[a-z0-9-]+)(?:,\s*(.+))?\)$/i.exec(value);
    if (variable !== null) return evaluate(vars.get(variable[1] ?? "") ?? variable[2]);
    const minMatch = /^min\((.+)\)$/i.exec(value);
    if (minMatch !== null) return Math.min(...splitTop(minMatch[1] ?? "").map(evaluate));
    const maxMatch = /^max\((.+)\)$/i.exec(value);
    if (maxMatch !== null) return Math.max(...splitTop(maxMatch[1] ?? "").map(evaluate));
    const clampMatch = /^clamp\((.+)\)$/i.exec(value);
    if (clampMatch !== null) {
      const [low = 0, preferred = 0, high = 0] = splitTop(clampMatch[1] ?? "").map(evaluate);
      return Math.min(Math.max(low, preferred), high);
    }
    const calcMatch = /^calc\((.+)\)$/i.exec(value);
    if (calcMatch !== null) {
      return (calcMatch[1] ?? "").split("+").reduce((total, sum) => {
        const product = sum.split("*").reduce((value, term) => value * evaluate(term.trim()), 1);
        return total + product;
      }, 0);
    }
    const rem = /^(-?[\d.]+)rem$/i.exec(value);
    if (rem !== null) return Number(rem[1]) * 16;
    const px = /^(-?[\d.]+)px$/i.exec(value);
    if (px !== null) return Number(px[1]);
    const vw = /^(-?[\d.]+)vw$/i.exec(value);
    if (vw !== null) return (Number(vw[1]) * viewport) / 100;
    if (/^-?[\d.]+$/.test(value)) return Number(value);
    throw new Error(`unsupported token value: ${value}`);
  }

  return (name) => {
    const raw = vars.get(name);
    if (raw === undefined) throw new Error(`missing token: ${name}`);
    return evaluate(raw);
  };
}

const WIDTH_TOKENS: Readonly<Record<Layout, string>> = {
  form: "--dialog-form-w",
  dialog: "--dialog-w",
  split: "--dialog-split-w",
  workspace: "--workspace-w",
};

function widthsAt(viewport: number): Record<Layout, number> {
  const at = scaleAt(viewport);
  return {
    form: at(WIDTH_TOKENS.form),
    dialog: at(WIDTH_TOKENS.dialog),
    split: at(WIDTH_TOKENS.split),
    workspace: at(WIDTH_TOKENS.workspace),
  };
}

function widthRule(layout: Layout): string {
  return new RegExp(`\\[data-layout="${layout}"\\]\\s*{([^}]*)}`).exec(utilities)?.[1] ?? "";
}

/** 0 means the rule is unlayered: it outranks every `@layer utilities` class. */
function braceDepthAt(source: string, index: number): number {
  let depth = 0;
  for (let cursor = 0; cursor < index; cursor += 1) {
    if (source[cursor] === "{") depth += 1;
    else if (source[cursor] === "}") depth -= 1;
  }
  return depth;
}

const DIALOG_SOURCES = [alertDialog, connectWallet, marginMode, leverageModal];

describe("modal frame follows the indicator modal", () => {
  test("the reference owns the header pad, the body gap and the row pitch", () => {
    expect(scale).toContain("--panel-pad: calc(0.875rem * var(--density-k));");
    expect(scale).toContain("--gap-stack: var(--space-3);");
    expect(scale).toContain("--control-gap: calc(0.5rem * var(--density-k));");
    expect(utilities).toContain("padding: var(--panel-pad);");

    expect(indicatorCategoryList).toContain("gap-inline p-panel");
    expect(indicatorExplorer).toContain("gap-(--control-gap)");
    expect(indicatorExplorer).toContain("gap-1");
    expect(indicatorExplorer).toContain("px-3 py-2");
    expect(indicatorInsights).toContain("grid gap-stack");
    expect(indicatorConfig).toContain("gap-field");
  });

  test("the shared frame turns the reference pad into header, body and footer rules", () => {
    expect(dialog).toContain("px-(--panel-pad) pt-(--panel-pad)");
    expect(dialog).toContain("space-y-(--gap-stack) overflow-y-auto px-(--panel-pad)");
    expect(dialog).toContain("px-(--panel-pad) pb-(--panel-pad)");
    expect(dialog).toContain("gap-(--control-gap)");
    expect(dialog).toContain('type DialogLayoutName = "form" | "dialog" | "split" | "workspace";');
    expect(dialog).not.toContain('layout = "dialog"');
  });

  test("every dialog uses the one frame gap and adds no frame padding of its own", () => {
    for (const modal of MODALS) {
      const contents = tags(modal.source, "DialogContent");
      expect(contents.length).toBeGreaterThan(0);

      for (const content of contents) {
        expect(content).toContain(`layout="${modal.layout}"`);
        expect(classNameOf(content)).toBe(FRAME_GAP);
      }

      for (const part of modal.parts) {
        for (const slot of ["DialogHeader", "DialogBody", "DialogFooter"]) {
          for (const tag of tags(part, slot)) {
            expect(classNameOf(tag)).toBe("");
          }
        }
      }

      expect(modal.source).not.toMatch(/w-\(--dialog-form-max\)/);
      expect(modal.source).not.toMatch(/\[--(?:control|action)-h:/);
      expect(modal.source).not.toContain("data-glass=");
    }

    expect(indicatorModal).toContain('layout="workspace"');
  });

  test("the header and the scrolling body are the shared primitives", () => {
    for (const modal of MODALS) {
      expect(tags(modal.source, "DialogHeader").length).toBe(modal.dialogs);
      expect(tags(modal.source, "DialogBody").length).toBe(modal.dialogs);

      const frameParts = modal.parts.join("\n");
      expect(tags(frameParts, "DialogFooter").length).toBe(modal.footer ? modal.dialogs : 0);
    }

    expect(indicatorModal).toContain("<DialogTitle");
  });

  test("the options list and the field list keep the reference row rhythm", () => {
    expect(marginOptions).toContain('className="flex flex-col gap-1"');
    expect(marginOptions).toContain("px-3 py-2");

    expect(connectWalletPanels).toContain('className="flex flex-col gap-1"');
    expect(connectWallet).not.toContain("--header-nav-gap");

    expect(leveragePanel).toContain("gap-field");
    expect(leveragePanel).toContain("h-control items-center justify-between");
  });

  test("footer actions ride the one action height", () => {
    for (const footer of [quickAlertFooter, fullAlertFooter]) {
      expect(footer).toContain("<DialogFooter>");
      expect(footer).not.toContain("h-control!");
      expect((footer.match(/size="md"/g) ?? []).length).toBe(2);
    }

    for (const modal of [marginMode, leverageModal]) {
      expect(modal).toContain("<DialogFooter>");
      expect(modal).toContain('size="md"');
      expect(modal.indexOf("</DialogBody>")).toBeLessThan(modal.indexOf("<DialogFooter>"));
      expect(modal.indexOf("<DialogFooter>")).toBeLessThan(modal.indexOf("onClick={confirm}"));
    }
  });
});

describe("one width ladder owned by the frame", () => {
  test("each content shape names exactly one width token and one width rule", () => {
    expect(scale.match(/--dialog-form-w:/g)).toHaveLength(1);
    expect(scale.match(/--dialog-w:/g)).toHaveLength(1);
    expect(scale.match(/--dialog-split-w:/g)).toHaveLength(1);
    expect(scale.match(/--workspace-w:/g)).toHaveLength(2);

    for (const layout of ["form", "dialog", "split"] as const) {
      const block = widthRule(layout);
      expect(block).toContain(`width: var(${WIDTH_TOKENS[layout]})`);
      expect(block.match(/(?:^|[\s;])width:/g)).toHaveLength(1);
    }

    expect(scale).not.toContain("--dialog-form-max");
    expect(utilities).not.toContain("--dialog-form-max");
  });

  test("the ladder is strictly content-ordered at every wide viewport", () => {
    for (const viewport of [1024, 1392, 5120]) {
      const width = widthsAt(viewport);
      expect(width.form).toBeLessThan(width.dialog);
      expect(width.dialog).toBeLessThan(width.split);
      expect(width.split).toBeLessThan(width.workspace);
    }

    for (const viewport of [1024, 1392, 5120]) {
      const width = widthsAt(viewport);
      expect({ form: width.form, dialog: width.dialog, split: width.split }).toEqual({
        form: 480,
        dialog: 576,
        split: 768,
      });
    }
    expect(widthsAt(1392).workspace).toBeCloseTo(1085.76, 2);
    expect(widthsAt(5120).workspace).toBe(2240);
  });

  test("the form rule is unlayered, so no base class or later utility outranks it", () => {
    const rule = utilities.indexOf('[data-layout="form"] {');
    expect(rule).toBeGreaterThan(-1);
    expect(braceDepthAt(utilities, rule)).toBe(0);
    expect(utilities.match(/\[data-layout="form"\]\s*{[^}]*width:/g)).toHaveLength(1);
    expect(dialog).not.toMatch(/style=\{\{[^}]*width/);
    expect(tags(leverageModal, "DialogContent")[0]).not.toMatch(WIDTH_CLASS);
  });

  test("assigns each modal by content shape", () => {
    for (const modal of CONTENT_LAYOUTS) {
      for (const content of tags(modal.source, "DialogContent")) {
        expect({ modal: modal.name, layout: /layout="([a-z]+)"/.exec(content)?.[1] }).toEqual({
          modal: modal.name,
          layout: modal.layout,
        });
      }
    }
  });

  test("no dialog frame carries a width class", () => {
    for (const modal of CONTENT_LAYOUTS) {
      for (const content of tags(modal.source, "DialogContent")) {
        expect({ modal: modal.name, width: WIDTH_CLASS.exec(classNameOf(content))?.[0] }).toEqual({
          modal: modal.name,
          width: undefined,
        });
      }
    }
  });

  test("a new DialogContent without a layout fails the scan", () => {
    const missing: string[] = [];
    for (const file of tsxFiles(SRC_DIR)) {
      for (const tag of tags(readFileSync(file, "utf8"), "DialogContent")) {
        if (!/layout="(?:form|dialog|split|workspace)"/.test(tag)) missing.push(file);
      }
    }
    expect(missing).toEqual([]);
  });

  test("no dialog frame outside the checked list opts into its own width", () => {
    const offenders: string[] = [];
    for (const file of tsxFiles(SRC_DIR)) {
      for (const tag of tags(readFileSync(file, "utf8"), "DialogContent")) {
        // The nav sheet spans the viewport by design and is not a modal.
        if (tag.includes('data-sheet="nav"')) continue;
        if (WIDTH_CLASS.test(classNameOf(tag))) offenders.push(file);
      }
    }
    expect(offenders).toEqual([]);
  });
});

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

  test("a nested dialog keeps the glass instead of flattening", () => {
    expect(material).toContain(':not([data-slot="dialog-content"])');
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

describe("the form width exposes alignment, not padding hacks", () => {
  test("the alert note and its text share one control gap", () => {
    expect(alert).toContain("gap-(--control-gap)");
    expect(alert).toContain("items-start");
    expect(alert).not.toMatch(/\bpy-/);
    expect(alert).not.toContain("data-role");
  });

  test("the ticks ride the track edges", () => {
    expect(slider).toContain('thumbAlignment="edge"');
    expect(leveragePanel).toContain('isFirst && "left-0"');
    expect(leveragePanel).toContain('isLast && "right-0"');
  });

  test("the hint belongs to the slider field block", () => {
    const field = leveragePanel.indexOf('data-slot="leverage-field"');
    const hint = leveragePanel.indexOf("Max position size");
    const risk = leveragePanel.indexOf('data-slot="leverage-risk"');

    expect(field).toBeGreaterThan(-1);
    expect(hint).toBeGreaterThan(field);
    expect(risk).toBeGreaterThan(hint);
    expect(leveragePanel.slice(field, risk)).toContain("Max position size");
  });

  test("the leverage form keeps the ladder gaps", () => {
    expect(leverageModal).toContain('layout="form"');
    expect(leveragePanel).not.toContain("space-y-");
    expect(leveragePanel).toMatch(/leverage-panel" className="flex min-h-0 flex-col gap-stack"/);
    expect(leveragePanel).toMatch(/leverage-field"[\s\S]*?gap-field/);
    expect(leveragePanel).toContain('data-slot="leverage-risk"');
  });
});

describe("every dialog closes in flow and opens unfocused", () => {
  test("each dialog hides the floating close and renders the in-flow one", () => {
    for (const modal of MODALS) {
      for (const content of tags(modal.source, "DialogContent")) {
        expect(content).toContain("showCloseButton={false}");
        expect(content).not.toContain("initialFocus");
      }
    }

    for (const source of DIALOG_SOURCES) {
      expect(source).toContain("<DialogTitleRow>");
    }
    expect((alertDialog.match(/<DialogCloseButton \/>/g) ?? []).length).toBe(1);
    expect(leverageModal).toContain("<DialogCloseButton />");
    expect(connectWallet).toContain("<DialogCloseButton />");
    expect(marginMode).toContain("<DialogCloseButton />");
  });

  test("the shared close is a dismiss icon in flow at --icon-btn", () => {
    expect(dialog).toContain(
      '<DialogClose render={<Button variant="dismiss" size="icon" aria-label="Close" />}>',
    );
    const closeBlock = dialog.slice(
      dialog.indexOf("function DialogCloseButton"),
      dialog.indexOf("export {"),
    );
    expect(closeBlock).not.toContain("absolute");
    expect(scaleAt(1392)("--icon-btn")).toBe(40);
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
