/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

function read(path: string): string {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

function classConstant(source: string, name: string): string {
  const match = new RegExp(`const ${name} =\\s*"([\\s\\S]*?)";`).exec(source);
  if (match?.[1] === undefined) throw new Error(`missing class constant: ${name}`);
  return match[1];
}

function declaration(source: string, name: string): string[] {
  return [...source.matchAll(new RegExp(`${name}\\s*:\\s*([^;]+);`, "g"))].map((match) =>
    (match[1] ?? "").replaceAll(/\s+/g, " ").trim(),
  );
}

const picker = read("../../components/ui/picker.tsx");
const choiceCard = read("../../components/ui/choice-card.tsx");
const choiceSheet = read("../../components/ui/choice-sheet.tsx");
const nativeSelect = read("../../components/ui/native-select.tsx");
const semantic = read("../tokens.semantic.css");
const scale = read("../tokens.scale.css");

describe("picker trigger surface", () => {
  test("the chip and row triggers are flat buttons with no panel paint of their own", () => {
    for (const name of ["CHIP_TRIGGER_CLASS", "ROW_TRIGGER_CLASS"]) {
      const trigger = classConstant(picker, name);
      expect(trigger).toContain("hit-area");
      expect(trigger).toContain("press");
      expect(trigger).not.toContain("shadow");
      expect(trigger).not.toContain("border");
      expect(trigger).not.toContain("backdrop");
      expect(trigger).not.toContain("data-material");
    }

    expect(classConstant(picker, "CHIP_TRIGGER_CLASS")).toContain("bg-(--option-card-bg)");
  });

  test("the sheet keeps the settings-driven panel padding and spacing", () => {
    const sheet = classConstant(picker, "SHEET_CLASS");
    expect(sheet).not.toContain("--panel-pad");
    expect(sheet).not.toContain("--space-3");
  });
});

describe("picker card sheet surface", () => {
  test("routes the mobile select through the card sheet instead of an anchored glass menu", () => {
    expect(picker).toContain("<MobileSheet");
    expect(picker).toContain("ChoiceCardGroup");
    expect(picker).toContain('aria-haspopup="dialog"');
    expect(picker).toContain('sheet="picker-confirm"');
    expect(picker.split("<MobileSheet").length - 1).toBe(2);
    expect(picker).not.toContain("DropdownMenu");
    expect(picker).not.toContain("menuitemradio");
    expect(picker).not.toContain('aria-haspopup="menu"');
    expect(picker).not.toContain('role="menu"');
    expect(picker).not.toContain('data-role="chrome"');
  });

  test("the select path owns no anchored menu, raw dialog, scrim or native select", () => {
    for (const forbidden of [
      "<DropdownMenu",
      "<Dialog",
      'role="dialog"',
      "<select",
      'role="combobox"',
      "menuitemradio",
      'aria-haspopup="menu"',
    ]) {
      expect(picker).not.toContain(forbidden);
    }
  });

  test("no select file declares a picker sheet id", () => {
    for (const file of [picker, choiceCard, choiceSheet, nativeSelect]) {
      expect(file).not.toContain('sheet="picker"');
      expect(file).not.toContain('sheet="picker-search"');
    }
  });
});

describe("choice card surface", () => {
  test("paints a native card radio with a 1px rest edge and a 2px selected edge, fill and checked input", () => {
    const base = classConstant(choiceCard, "CARD_CLASS");
    for (const token of [
      "bg-(--choice-card-bg)",
      "border-(--choice-card-border)",
      "rounded-(--choice-card-radius)",
      "p-(--choice-card-pad)",
      "gap-(--choice-card-gap)",
      "focus-has",
      "active:bg-(--control-active-bg)",
      "has-[:disabled]:opacity-(--state-disabled-opacity)",
    ]) {
      expect(base).toContain(token);
    }
    expect(base).not.toContain("backdrop");
    expect(base).not.toContain("shadow");

    const selected = classConstant(choiceCard, "CARD_SELECTED_CLASS");
    expect(selected).toContain("outline-2");
    expect(selected).toContain("-outline-offset-2");
    expect(selected).toContain("border-(--choice-card-border-selected)");
    expect(selected).toContain("outline-(--choice-card-border-selected)");
    expect(selected).toContain("bg-(--choice-card-fill-selected)");

    expect(classConstant(choiceCard, "CARD_SINGLE_LINE_CLASS")).toBe(
      "min-h-(--choice-card-min-h-single)",
    );
    expect(classConstant(choiceCard, "CARD_TWO_LINE_CLASS")).toBe(
      "min-h-(--choice-card-min-h-two)",
    );
    expect(choiceCard).toContain("text-[length:var(--choice-card-title-size)]");
    expect(choiceCard).toContain("text-[length:var(--choice-card-desc-size)]");
    expect(choiceCard).toContain('type="radio"');
    expect(choiceCard).toContain("checked={selected}");
    expect(choiceCard).toContain('className="sr-only"');
    expect(choiceCard).not.toContain('role="radio"');
    expect(choiceCard).toContain("<fieldset");
    expect(choiceCard).toContain("<legend");
    expect(choiceCard).not.toContain('role="group"');
    expect(choiceCard).toContain('role="radiogroup"');
    expect(choiceCard).toContain("aria-label={label}");
    expect(choiceCard).not.toContain("aria-checked");
    expect(choiceCard).not.toContain("--accent-ink");
    expect(choiceCard).not.toContain("backdrop");
    expect(choiceCard).not.toMatch(/#[0-9a-f]{3,8}\b/i);
  });

  test("leaves no tick slot, tick icon or check prop in any select card", () => {
    for (const file of [choiceCard, picker, choiceSheet]) {
      expect(file).not.toContain("Check");
      expect(file).not.toContain("checkIcon");
      expect(file).not.toContain("choice-card-check");
      expect(file).not.toContain("picker-check");
      expect(file).not.toContain("choice-sheet-check");
      expect(file).not.toContain("DEFAULT_CHECK");
    }
  });

  test("the picker has no prop-change effect resetting open state", () => {
    expect(picker).not.toContain("if (disabled) setOpen(false)");
    expect(picker).toContain('key={disabled ? "disabled" : "enabled"}');
  });

  test("declares the choice card tokens from selected ink, material alpha and density", () => {
    const background = declaration(semantic, "--choice-card-bg");
    expect(background).toHaveLength(1);
    expect(background[0]).toContain("color-mix(");
    expect(background[0]).toContain("var(--material-alpha)");
    expect(background[0]).toContain("var(--neutral-base)");
    expect(background[0]).toContain("var(--surface-elevated)");
    expect(background[0]).not.toMatch(/(?:oklch|rgb|hsl)\(|#/);

    const semanticAliases: readonly (readonly [string, string])[] = [
      ["--choice-card-border", "var(--border-subtle)"],
      ["--choice-card-fill-selected", "var(--selected-fill)"],
      ["--choice-card-border-selected", "var(--selected-ink)"],
      ["--choice-card-pad", "var(--space-3)"],
      ["--choice-card-gap", "var(--space-2)"],
    ];
    for (const [name, value] of semanticAliases) {
      expect(declaration(semantic, name)).toEqual([value]);
    }
    expect(declaration(semantic, "--choice-card-ink-selected")).toEqual([]);
    expect(semantic.match(/--selected-fill\s*:/g) ?? []).toHaveLength(1);

    const scaleAliases: readonly (readonly [string, string])[] = [
      ["--choice-card-radius", "var(--r-inner)"],
      ["--choice-card-title-size", "var(--sheet-title)"],
      ["--choice-card-desc-size", "var(--text-body)"],
      ["--choice-card-min-h-single", "max(var(--ctl-h), calc(var(--space-6) + var(--space-3)))"],
      ["--choice-card-min-h-two", "max(var(--ctl-h), calc(var(--space-6) + var(--space-4)))"],
    ];
    for (const [name, value] of scaleAliases) {
      expect(declaration(scale, name)).toEqual([value]);
    }
  });
});

describe("picker accent and wrappers", () => {
  test("the selected confirm row uses the shared selected edge and fill, not a literal color", () => {
    expect(picker).toContain("border-(--choice-card-border-selected)");
    expect(picker).toContain("bg-(--choice-card-fill-selected)");
    expect(picker).not.toContain("text-(--accent-ink)");
    expect(choiceSheet).not.toContain("text-(--accent-ink)");
    expect(picker).not.toContain("text-info");
    expect(choiceSheet).not.toContain("text-info");
    expect(picker).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(choiceSheet).not.toMatch(/#[0-9a-f]{3,8}\b/i);
  });

  test("native-select keeps the desktop element and routes the mobile wrapper to the card sheet", () => {
    expect(nativeSelect).toContain("<select");
    expect(nativeSelect).toContain('data-slot="native-select"');
    expect(nativeSelect).not.toContain("DropdownMenu");
    expect(nativeSelect).not.toContain("MobileSheet");

    const mobilePath = nativeSelect.slice(nativeSelect.indexOf("function MobileSelect("));
    expect(mobilePath).toContain('presentation="choice"');
    expect(mobilePath).not.toContain("<select");
    expect(mobilePath).not.toContain("MobileSheet");
  });

  test("choice-sheet is a card picker with no direct sheet or native select", () => {
    expect(choiceSheet).toContain('from "@/components/ui/picker"');
    expect(choiceSheet).toContain('presentation="choice"');
    expect(choiceSheet).not.toContain("MobileSheet");
    expect(choiceSheet).not.toContain("<select");
    expect(choiceSheet).not.toContain("backdrop");
  });
});
