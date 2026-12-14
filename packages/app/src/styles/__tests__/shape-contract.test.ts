/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

function read(name: string): string {
  return readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
}

const scale = read("tokens.scale.css");
const utilities = read("utilities.css");
const preferences = read("preferences.css");
const moduleCss = read("module.css");
const surface = readFileSync(
  new URL("../../components/surface/surface.tsx", import.meta.url),
  "utf8",
);
const button = readFileSync(new URL("../../components/ui/button.tsx", import.meta.url), "utf8");
const tabs = readFileSync(new URL("../../components/ui/tabs.tsx", import.meta.url), "utf8");
const segmented = readFileSync(
  new URL("../../components/ui/segmented.tsx", import.meta.url),
  "utf8",
);
const input = readFileSync(new URL("../../components/ui/input.tsx", import.meta.url), "utf8");
const nativeSelect = readFileSync(
  new URL("../../components/ui/native-select.tsx", import.meta.url),
  "utf8",
);
const toggle = readFileSync(new URL("../../components/ui/toggle.tsx", import.meta.url), "utf8");
const dropdownMenu = readFileSync(
  new URL("../../components/ui/dropdown-menu.tsx", import.meta.url),
  "utf8",
);
const table = readFileSync(new URL("../../components/ui/table.tsx", import.meta.url), "utf8");
const monthDayCell = readFileSync(
  new URL("../../features/calendar/components/month-day-cell.tsx", import.meta.url),
  "utf8",
);
const eventChip = readFileSync(
  new URL("../../features/calendar/components/event-chip.tsx", import.meta.url),
  "utf8",
);
const eventRow = readFileSync(
  new URL("../../features/calendar/components/event-row.tsx", import.meta.url),
  "utf8",
);

function declarations(source: string, name: string): string[] {
  return [...source.matchAll(new RegExp(`${name}(?![\\w-])\\s*:\\s*([^;]+);`, "g"))].map((match) =>
    (match[1] ?? "").replaceAll(/\s+/g, " ").trim(),
  );
}

interface Rule {
  selector: string;
  body: string;
}

function rules(source: string): Rule[] {
  return [...source.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => ({
    selector: (match[1] ?? "").replaceAll(/\s+/g, " ").trim(),
    body: match[2] ?? "",
  }));
}

function hasRule(source: string, selector: RegExp, declaration: string | RegExp): boolean {
  return rules(source).some(
    (rule) =>
      selector.test(rule.selector) &&
      (typeof declaration === "string"
        ? rule.body.includes(declaration)
        : declaration.test(rule.body)),
  );
}

const INNER_FLOOR = "max(calc(var(--r-outer) - var(--inset)), 0px)";

function firstDeclarations(...sources: string[]): Map<string, string> {
  const tokens = new Map<string, string>();
  for (const source of sources) {
    for (const match of source.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
      const name = match[1] ?? "";
      if (!tokens.has(name)) {
        tokens.set(name, (match[2] ?? "").replaceAll(/\s+/g, " ").trim());
      }
    }
  }
  return tokens;
}

const BASE = firstDeclarations(scale, utilities, moduleCss);

function calcLength(
  expression: string,
  tokens: Map<string, string>,
  seen: ReadonlySet<string>,
): number {
  for (const operator of [" * ", " / ", " - ", " + "]) {
    const index = expression.lastIndexOf(operator);
    if (index < 0) continue;
    const left = calcLength(expression.slice(0, index), tokens, seen);
    const right = calcLength(expression.slice(index + operator.length), tokens, seen);
    if (operator === " * ") return left * right;
    if (operator === " / ") return left / right;
    if (operator === " - ") return left - right;
    return left + right;
  }
  return length(expression, tokens, seen);
}

function length(
  value: string,
  tokens: Map<string, string>,
  seen: ReadonlySet<string> = new Set<string>(),
): number {
  const text = value.replaceAll("_", " ").replaceAll(/\s+/g, " ").trim();
  const rem = /^(-?\d+(?:\.\d+)?)rem$/.exec(text);
  if (rem !== null) return Number(rem[1]) * 16;
  const px = /^(-?\d+(?:\.\d+)?)px$/.exec(text);
  if (px !== null) return Number(px[1]);
  const bare = /^(-?\d+(?:\.\d+)?)$/.exec(text);
  if (bare !== null) return Number(bare[1]);
  const reference = /^var\((--[\w-]+)(?:,\s*(.+))?\)$/.exec(text);
  if (reference !== null) {
    const name = reference[1] ?? "";
    if (seen.has(name)) throw new Error(`radius cycle at ${name}`);
    const declared = tokens.get(name) ?? reference[2];
    if (declared === undefined) throw new Error(`unresolved ${name}`);
    return length(declared, tokens, new Set([...seen, name]));
  }
  const range = /^clamp\((.+),\s*(.+),\s*(.+)\)$/.exec(text);
  if (range !== null) {
    return Math.min(
      Math.max(length(range[1] ?? "", tokens, seen), length(range[2] ?? "", tokens, seen)),
      length(range[3] ?? "", tokens, seen),
    );
  }
  const extreme = /^(max|min)\((.+),\s*(.+)\)$/.exec(text);
  if (extreme !== null) {
    const values = [length(extreme[2] ?? "", tokens, seen), length(extreme[3] ?? "", tokens, seen)];
    return extreme[1] === "max" ? Math.max(...values) : Math.min(...values);
  }
  const calc = /^calc\((.+)\)$/.exec(text);
  if (calc !== null) return calcLength(calc[1] ?? "", tokens, seen);
  throw new Error(`unresolved length: ${text}`);
}

function ruleTokens(rule: Rule): Map<string, string> {
  const tokens = new Map(BASE);
  for (const match of rule.body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    tokens.set(match[1] ?? "", (match[2] ?? "").replaceAll(/\s+/g, " ").trim());
  }
  return tokens;
}

const SHAPE_DEFINED = [
  /\[data-shape="circle"\]/,
  /\[data-variant="cta"\]/,
  /\[data-slot="tabs-trigger"\]/,
  /\[data-slot="segmented"\] > \[data-role="control"\]/,
];

function remLiteral(name: string): number {
  const match = /([\d.]+)rem/.exec(declarations(scale, name)[0] ?? "");
  if (match === null) throw new Error(`missing rem literal on ${name}`);
  return Number(match[1]);
}

const SRC = fileURLToPath(new URL("../../", import.meta.url));

// Mobile rows keep a 44px minimum touch target; the coarse hit layer only adds it on touch,
// so these rows own their floor explicitly rather than leaning on hit-area padding.
const H11_FIXTURES = [
  join(SRC, "components/ui/sheet.tsx"),
  join(SRC, "features/calendar/components/calendar-filters.tsx"),
  join(SRC, "features/calendar/mobile/mobile-week-strip.tsx"),
  join(SRC, "features/settings/mobile/mobile-settings-sheet.tsx"),
].sort();

const RAW_44_FIXTURES = [
  join(SRC, "components/mobile/mobile-glass-icon-button.tsx"),
  join(SRC, "features/asset-detail/mobile/market-picker/market-picker-row.tsx"),
].sort();

const TOUCH_REM_FIXTURES = [
  join(SRC, "features/asset-detail/mobile/indicator/indicator-sheet.tsx"),
  join(SRC, "styles/tokens.scale.css"),
].sort();

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === "__tests__" || entry.name === "node_modules") return [];
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    if (!/\.(ts|tsx|css)$/.test(entry.name)) return [];
    if (/\.(test|spec)\.(ts|tsx)$/.test(entry.name)) return [];
    return [path];
  });
}

const sources = sourceFiles(SRC).map((path) => ({ path, text: readFileSync(path, "utf8") }));

function offenders(pattern: RegExp): string[] {
  return sources.filter((file) => pattern.test(file.text)).map((file) => file.path);
}

const coarseAt = scale.indexOf("@media (pointer: coarse)");
const wideAt = scale.indexOf("@media (min-width: 2200px)");
const coarse = scale.slice(coarseAt, wideAt);
const fine = scale.slice(0, coarseAt) + scale.slice(wideAt);

describe("control scale", () => {
  test("pins the compact visual ladder and leaves only the CTA room to clamp", () => {
    const ladder = [
      ["--ctl-xs", "1.625rem"],
      ["--ctl-sm", "1.875rem"],
      ["--ctl-md", "2rem"],
      ["--ctl-lg", "2.25rem"],
    ] as const;
    for (const [name, value] of ladder) {
      expect(declarations(scale, name)[0]).toBe(value);
    }
    expect(declarations(scale, "--action-h")[0]).toBe("2.5rem");

    const cta = declarations(fine, "--ctl-xl")[0] ?? "";
    expect(cta.startsWith("clamp(")).toBe(true);
    expect(cta).toContain("2.875rem");
    expect(cta).toContain("3rem");

    expect(declarations(scale, "--control-h-xs")).toEqual(["var(--ctl-xs)"]);
    expect(declarations(scale, "--control-h-sm")).toEqual(["var(--ctl-sm)"]);
    expect(declarations(scale, "--control-h-md")).toEqual(["var(--ctl-md)"]);
    expect(declarations(scale, "--control-h-lg")).toEqual(["var(--ctl-lg)"]);
    expect(declarations(scale, "--control-h-cta")).toEqual(["var(--ctl-xl)"]);
  });

  test("steps the ladder up only inside the mobile shell", () => {
    const mobileAt = scale.indexOf("@media (max-width: 63.999rem)");
    const mobileEnd = scale.indexOf("@media (min-width: 1024px)", mobileAt);
    expect(mobileAt).toBeGreaterThan(-1);
    expect(mobileEnd).toBeGreaterThan(mobileAt);
    const mobile = scale.slice(mobileAt, mobileEnd);
    expect(mobile).toContain("--ctl-md: 2.125rem;");
    expect(mobile).toContain("--ctl-lg: 2.5rem;");
    expect(fine).not.toContain("2.125rem");
    expect(fine).not.toContain("--ctl-lg: 2.5rem;");
  });

  test("derives the capsule radius from the local control height and the preset", () => {
    const values = declarations(`${scale}\n${utilities}`, "--r-cap");
    expect(values).toEqual(["calc(var(--ctl-h) / 2 * var(--radius-k))"]);
    expect(utilities).toContain(
      ':is([data-shape], [data-group="capsule"]) {\n    --r-cap: calc(var(--ctl-h) / 2 * var(--radius-k));\n  }',
    );
  });

  test("clamps the rect radius to the chip floor and subtracts the inset", () => {
    const rect = declarations(scale, "--r-rect")[0] ?? "";
    expect(rect.startsWith("clamp(")).toBe(true);
    expect(rect).toContain("var(--radius-chip)");
    expect(rect).toContain("calc(var(--ctl-h) * 0.28 * var(--radius-k))");
    expect(rect).toContain("calc(0.75rem * var(--radius-k))");
    expect(declarations(scale, "--r-inner")[0]).toBe(INNER_FLOOR);
  });

  test("scales every radius family and the capsule from the preset", () => {
    for (const name of [
      "--radius-chip",
      "--radius-control",
      "--radius-panel",
      "--radius-overlay",
    ]) {
      expect(declarations(scale, name)[0]).toContain("var(--radius-k)");
    }
    expect(declarations(utilities, "--r-cap")[0]).toContain("var(--radius-k)");
  });

  test("keeps the viewport out of the header height", () => {
    const header = declarations(scale, "--app-header-height")[0] ?? "";
    expect(header).toContain("var(--ctl-lg)");
    expect(header).not.toContain("vw");
  });
});

describe("preset ownership", () => {
  test("leaves the default ui scale and the dense control height to their owners", () => {
    expect(preferences).not.toContain('data-ui-scale="default"');
    expect(preferences).not.toContain("--control-h");
  });
});

describe("hit target", () => {
  test("raises the minimum only on coarse pointers", () => {
    expect(declarations(scale, "--hit-min")).toHaveLength(2);
    expect(declarations(fine, "--hit-min")).toEqual(["0px"]);
    expect(declarations(coarse, "--hit-min")).toEqual(["2.75rem"]);
    expect(fine).not.toMatch(/--(?:hit-min|menu-row-h)\s*:[^;]*2\.75rem/);
  });

  test("keeps every raw touch size in the approved fixtures", () => {
    expect([...offenders(/44px/)].sort()).toEqual(RAW_44_FIXTURES);
    expect(offenders(/(?<![\w-])(?:h|min-h|max-h|size)-11\b/).sort()).toEqual(H11_FIXTURES);
    expect([...offenders(/\b2\.75rem\b/)].sort()).toEqual(TOUCH_REM_FIXTURES);
  });

  test("never expresses a control height with a spacing utility", () => {
    const spacingHeight = /(?<![\w-])(?:h|min-h|max-h|size)-(?:11|44)(?![\w-])/;
    for (const source of [scale, utilities, button, tabs, segmented, input, nativeSelect, toggle]) {
      expect(source).not.toMatch(spacingHeight);
      expect(source).not.toMatch(/\b44px\b/);
    }
  });

  test("owns 44px in the hit layer only", () => {
    expect(declarations(fine, "--hit-min")).toEqual(["0px"]);
    expect(declarations(coarse, "--hit-min")).toEqual(["2.75rem"]);
    expect(hasRule(utilities, /\.hit-area::before/, "min-width: var(--hit-min)")).toBe(true);
    expect(hasRule(utilities, /\.hit-area::before/, "min-height: var(--hit-min)")).toBe(true);
    expect(hasRule(utilities, /\.hit-frame/, "min-height: var(--hit-min)")).toBe(true);
    expect(hasRule(utilities, /\.hit-frame/, "padding-block:")).toBe(true);
  });

  test("pairs every visual control with a hit layer", () => {
    for (const primitive of [button, tabs, segmented, toggle]) {
      expect(primitive).toContain("hit-area");
    }
    expect(input).toContain("hit-frame");
    expect(nativeSelect).toContain("hit-frame");
  });

  test("pairs a 34px visual control with a 44px hit area", () => {
    const controls = offenders(/\bh-\[2\.125rem\]/);
    expect(controls.length).toBeGreaterThan(0);
    for (const path of controls) {
      expect(readFileSync(path, "utf8")).toContain("hit-area");
    }
  });
});

describe("concentric radius", () => {
  test("keeps the zero floor on true-flush inner radii and resolves the nested cases", () => {
    expect(declarations(scale, "--r-inner")).toEqual([INNER_FLOOR]);
    for (const rule of rules(utilities)) {
      if (!/--inset\s*:\s*0px/.test(rule.body)) continue;
      expect(rule.body).toMatch(
        /--r-inner:\s*max\(calc\(var\(--r-outer\) - var\(--inset\)\), 0px\)/,
      );
    }
    expect(scale).not.toContain("0.125rem)");
    expect(utilities).not.toContain("0.125rem)");

    const px = (name: string): number => remLiteral(name) * 16;
    const inner = (outer: number, inset: number): number => Math.max(0, outer - inset);
    expect(inner(px("--radius-overlay"), px("--space-1"))).toBeCloseTo(14.4);
    expect(inner(px("--control-radius"), px("--space-1"))).toBeCloseTo(2.4);
    expect(inner(px("--control-radius"), 0)).toBeCloseTo(8);
    expect(inner(px("--radius-panel"), px("--space-4"))).toBeCloseTo(0);
    const ctlMd = remLiteral("--ctl-md");
    expect(ctlMd).toBe(2);
    expect(inner((ctlMd * 16) / 2, px("--space-1"))).toBeCloseTo(10.4);
  });

  test("declares outer, inset and inner on every recipe except shape-defined controls", () => {
    const incomplete = rules(utilities)
      .filter((rule) => /--r-outer\s*:/.test(rule.body))
      .filter((rule) => !SHAPE_DEFINED.some((pattern) => pattern.test(rule.selector)))
      .filter((rule) => !/--inset\s*:/.test(rule.body) || !/--r-inner\s*:/.test(rule.body))
      .map((rule) => rule.selector);
    expect(incomplete).toEqual([]);
  });

  test("keeps circle, CTA capsule and tabs/segmented triggers shape-defined", () => {
    expect(button).toContain('return variant === "cta" ? "capsule" : "rect";');
    expect(hasRule(utilities, /\[data-shape="circle"\]/, "--r-outer: 50%;")).toBe(true);
    const triggers = rules(utilities).filter((rule) =>
      /\[data-slot="tabs-trigger"\]|\[data-slot="segmented"\] > \[data-role="control"\]/.test(
        rule.selector,
      ),
    );
    expect(triggers.length).toBeGreaterThan(0);
    for (const rule of triggers) expect(rule.body).not.toMatch(/--inset\s*:/);
  });

  test("inherits the inner radius in dropdown items", () => {
    const dropdownInset =
      rules(utilities).some(
        (rule) =>
          rule.selector.includes("dropdown-menu-content") &&
          rule.selector.includes("dropdown-menu-item") &&
          /border-radius:\s*var\(--r-inner\)/.test(rule.body),
      ) || dropdownMenu.includes("rounded-(--r-inner)");
    expect(dropdownInset).toBe(true);
  });

  test("insets panel cards against the zero floor", () => {
    for (const role of ["pane", "overlay"]) {
      const selector = new RegExp(`\\[data-role="${role}"\\] > \\[data-role="card"\\]`);
      expect(hasRule(utilities, selector, /--r-inner\s*:/)).toBe(true);
      expect(hasRule(utilities, selector, /border-radius:\s*var\(--r-inner\)/)).toBe(true);
    }
  });

  test("floors the table radius at zero", () => {
    expect(table).toContain(",0px)");
    expect(table).not.toContain("0.125rem");
  });

  test("inherits the inner radius in calendar cells and chips", () => {
    for (const calendar of [monthDayCell, eventChip, eventRow]) {
      expect(calendar).toContain("rounded-(--r-inner)");
    }
  });

  test("keeps nested cards and wells above the zero floor", () => {
    const offenders = rules(utilities)
      .filter((rule) => /--r-inner\s*:/.test(rule.body))
      .filter((rule) => {
        const tokens = ruleTokens(rule);
        if ((tokens.get("--r-inner") ?? "").trim() !== INNER_FLOOR) return false;
        const inset = length("var(--inset)", tokens);
        if (inset === 0) return false;
        return Math.max(length("var(--r-outer)", tokens) - inset, 0) === 0;
      })
      .map((rule) => rule.selector);

    for (const source of sources.filter((file) => file.path.endsWith(".tsx"))) {
      for (const match of source.text.matchAll(
        /\[--r-outer:([^\]]+)\][^"'`\n]*\[--inset:([^\]]+)\][^"'`\n]*\[--r-inner:max\(calc\(var\(--r-outer\)[ _]+[-+][ _]+var\(--inset\)\),\s*0px\)\]/g,
      )) {
        const tokens = new Map([
          ...BASE,
          ["--r-outer", (match[1] ?? "").replaceAll("_", " ")],
          ["--inset", (match[2] ?? "").replaceAll("_", " ")],
        ]);
        const inset = length("var(--inset)", tokens);
        if (inset === 0) continue;
        if (Math.max(length("var(--r-outer)", tokens) - inset, 0) === 0) {
          const line = source.text.slice(0, match.index).split("\n").length;
          offenders.push(`${source.path.slice(SRC.length)}:${line}`);
        }
      }
    }

    expect(offenders).toEqual([]);
  });

  test("keeps nested cards and wells on the app radius family", () => {
    const appRadii = (tokens: Map<string, string>): number[] => [
      length("var(--r-rect)", tokens),
      length("var(--radius-control)", tokens),
    ];
    const nested = rules(utilities).filter(
      (rule) =>
        /--r-outer\s*:/.test(rule.body) &&
        /--r-inner\s*:/.test(rule.body) &&
        /\[data-role="(?:pane|overlay)"\] > \[data-role="card"\]|\[data-role="well"\]/.test(
          rule.selector,
        ),
    );
    expect(nested.length).toBeGreaterThan(0);

    for (const rule of nested) {
      const tokens = ruleTokens(rule);
      const inset = length("var(--inset)", tokens);
      const inner = length("var(--r-inner)", tokens);
      expect(rule.body).toMatch(/--r-outer:\s*var\(--(?:r-rect|radius-control)\)/);
      if (inset > 0) {
        expect(inner).toBeGreaterThan(0);
        expect(appRadii(tokens)).toContain(inner);
      }
      if (inner === 0) expect(inset).toBe(0);
    }

    for (const source of sources.filter((file) => file.path.endsWith(".tsx"))) {
      for (const match of source.text.matchAll(
        /\[--r-outer:([^\]]+)\][^"'`\n]*\[--inset:([^\]]+)\][^"'`\n]*\[--r-inner:([^\]]+)\]/g,
      )) {
        const tokens = new Map([
          ...BASE,
          ["--r-outer", (match[1] ?? "").replaceAll("_", " ")],
          ["--inset", (match[2] ?? "").replaceAll("_", " ")],
          ["--r-inner", (match[3] ?? "").replaceAll("_", " ")],
        ]);
        const inset = length("var(--inset)", tokens);
        const inner = length("var(--r-inner)", tokens);
        if (inset > 0) {
          expect(inner).toBeGreaterThan(0);
          expect(appRadii(tokens)).toContain(inner);
        }
        if (inner === 0) expect(inset).toBe(0);
      }
    }

    for (const rule of rules(utilities)) {
      if (!/--inset\s*:\s*0px/.test(rule.body)) continue;
      expect(rule.body).toMatch(
        /--r-inner:\s*max\(calc\(var\(--r-outer\) - var\(--inset\)\), 0px\)/,
      );
    }
  });

  test("allows a zero radius only on true-flush surfaces", () => {
    for (const rule of rules(`${utilities}\n${scale}\n${moduleCss}`)) {
      const zero =
        /(?:^|[;{\s])border-radius\s*:\s*0(?:px)?\s*(?:;|$)/.test(rule.body) ||
        /--r-inner\s*:\s*0(?:px)?\s*(?:;|$)/.test(rule.body);
      if (!zero) continue;
      expect(
        /:fullscreen|:-webkit-full-screen|--inset\s*:\s*0px/.test(`${rule.selector} ${rule.body}`),
      ).toBe(true);
    }
  });
});

describe("shape matrix", () => {
  test("keeps icon-only buttons circular as the one shape exception", () => {
    const icon = button.indexOf('if (size === "icon") return "circle";');
    const explicit = button.indexOf("if (shape !== undefined) return shape;");
    expect(icon).toBeGreaterThan(-1);
    expect(icon).toBeLessThan(explicit);
    expect(button).toContain('return variant === "cta" ? "capsule" : "rect";');
    expect(utilities).toContain(
      '[data-shape="circle"] {\n    --r-outer: 50%;\n    aspect-ratio: 1;\n    border-radius: 50%;\n  }',
    );
  });

  test("routes chip surfaces to the chip radius instead of the rect", () => {
    expect(surface).toContain('chip: "rounded-chip"');
    expect(utilities).toContain(".rounded-chip {\n    border-radius: var(--radius-chip);\n  }");
  });

  test("keeps the radius family and the shape in separate recipes", () => {
    expect(surface).toContain('control: "capsule"');
    expect(surface).toContain("data-shape={shape}");
    expect(surface).not.toMatch(/: "",/);
  });

  test("renders selects rectangular by default and capsular in a toolbar", () => {
    expect(nativeSelect).toContain('data-shape="rect"');
    expect(nativeSelect).toContain('surfaceAttrs({ role: "well" })');
    expect(nativeSelect).toContain("h-control w-full");
    expect(hasRule(utilities, /\[data-shape="rect"\]/, "--r-outer: var(--r-rect);")).toBe(true);
    expect(hasRule(utilities, /\[data-shape="rect"\]/, "border-radius: var(--r-rect);")).toBe(true);
    expect(utilities).toContain(".h-control {\n    height: var(--control-h);\n  }");
    expect(
      hasRule(
        utilities,
        /\[data-group="capsule"\] \[data-slot="native-select"\]/,
        "--r-outer: var(--r-cap);",
      ),
    ).toBe(true);
  });

  test("reads the capsule radius token in every capsule recipe", () => {
    expect(hasRule(utilities, /\[data-shape="capsule"\]/, "--r-outer: var(--r-cap);")).toBe(true);
    for (const declaration of [
      "--ctl-h: var(--action-h);",
      "--r-outer: var(--r-cap);",
      "--inset: var(--seg-inset);",
      "border-radius: var(--r-cap);",
    ]) {
      expect(hasRule(utilities, /\[data-group="capsule"\]/, declaration)).toBe(true);
    }
    for (const declaration of [
      "--r-outer: var(--r-cap);",
      "--inset: var(--seg-inset);",
      "border-radius: var(--r-cap);",
    ]) {
      expect(
        hasRule(utilities, /\[data-slot="tabs-list"\]\[data-variant="default"\]/, declaration),
      ).toBe(true);
      expect(hasRule(utilities, /\[data-slot="segmented"\]/, declaration)).toBe(true);
    }
    expect(utilities).not.toContain("border-radius: calc(var(--ctl-h) / 2)");
    expect(utilities).not.toMatch(/--r-outer:\s*calc\(var\(--ctl-h\) \/ 2\)/);
  });

  test("insets cards concentrically inside panes and overlays", () => {
    const cards = [
      [/\[data-role="pane"\] > \[data-role="card"\]/, "--r-outer: var(--r-rect);"],
      [/\[data-role="overlay"\] > \[data-role="card"\]/, "--r-outer: var(--r-rect);"],
    ] as const;
    for (const [selector, outer] of cards) {
      expect(hasRule(utilities, selector, outer)).toBe(true);
      expect(hasRule(utilities, selector, "--inset: var(--panel-pad);")).toBe(true);
      expect(hasRule(utilities, selector, "border-radius: var(--r-inner);")).toBe(true);
    }
  });
});
