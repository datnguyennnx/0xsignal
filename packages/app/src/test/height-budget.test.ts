/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join, posix } from "node:path";
import { fileURLToPath } from "node:url";

const SRC_ROOT = fileURLToPath(new URL("..", import.meta.url));

interface SourceFile {
  /** Path relative to `src`, using forward slashes. */
  readonly path: string;
  readonly source: string;
}

const ENTRY_FILES = [
  "features/asset-detail/mobile/mobile-asset-detail.tsx",
  "layouts/mobile/mobile-shell.tsx",
] as const;

const IMPORT_SPECIFIER = /\b(?:from|import|require)\s*\(?\s*["']([^"']+)["']/g;
const FORBIDDEN_HEIGHT = /(?<![-\w])(?:min-h|max-h|h|size)-(?:11|44)(?![-\w])/;
const RAW_HEIGHT = /(?<![-\w])(?:min-h|max-h|h)-\[([^\]]+)\]/g;
const RAW_44_HEIGHT = /(?<![-\w])(?:min-h|max-h|h|size)-\[44px\]/g;

const ALLOWED_RAW_HEIGHTS = new Map<string, readonly string[]>([
  ["layouts/mobile/mobile-menu-sheet.tsx", ["70dvh"]],
  ["components/ui/sheet.tsx", ["40dvh", "70dvh", "85dvh", "88dvh", "100dvh"]],
  ["features/asset-detail/mobile/mobile-chart-panel.tsx", ["40dvh", "15rem", "22.5rem", "58dvh"]],
  ["features/asset-detail/mobile/mobile-chart-toolbar.tsx", ["2.125rem"]],
  ["features/asset-detail/mobile/mobile-market-header.tsx", ["56px"]],
  ["features/asset-detail/mobile/mobile-chart-detail.tsx", ["56px"]],
  ["components/mobile/mobile-glass-icon-button.tsx", ["36px", "40px"]],
  ["features/asset-detail/mobile/mobile-market-picker-page.tsx", ["clamp(12rem,40dvh,18rem)"]],
  ["components/mobile/mobile-back-header.tsx", ["56px", "40px"]],
  ["features/trade/mobile/account-parts.tsx", ["4.5rem", "2.125rem"]],
  ["features/asset-detail/mobile/market-picker/market-picker-list.tsx", ["60px"]],
  ["features/asset-detail/mobile/market-picker/market-picker-row.tsx", ["60px"]],
  ["features/asset-detail/mobile/indicator/indicator-empty.tsx", ["8.5rem"]],
  ["features/asset-detail/mobile/indicator/indicator-row.tsx", ["3rem"]],
  ["features/alerts/mobile/mobile-alert-card.tsx", ["1.25rem"]],
  ["features/alerts/mobile/mobile-alerts.tsx", ["12rem"]],
  ["features/trade/mobile/mobile-account-detail.tsx", ["2.125rem"]],
  ["features/trade/mobile/mobile-positions-panel.tsx", ["2.125rem", "4.5rem"]],
  ["features/trade/mobile/order-form/quick-order-fields.tsx", ["36px"]],
  ["features/trade/mobile/order-form/order-form-shared.tsx", ["32px", "36px", "40px"]],
  ["features/trade/mobile/order-form/quick-order-summary.tsx", ["48px"]],
  ["features/trade/mobile/order-form/risk-section.tsx", ["40px"]],
  ["features/trade/mobile/order-form/tp-sl-editor.tsx", ["40px"]],
  ["features/trade/mobile/order-form/margin-mode-sheet.tsx", ["48px", "52px"]],
  ["features/trade/mobile/order-form/leverage-sheet.tsx", ["48px"]],
]);

function resolveSpecifier(specifier: string, fromFile: string): string | null {
  if (specifier.startsWith("@/")) return posix.normalize(specifier.slice(2));
  if (specifier.startsWith(".")) {
    return posix.normalize(posix.join(posix.dirname(fromFile), specifier));
  }
  return null;
}

function resolveFile(path: string): string | null {
  for (const candidate of [
    path,
    `${path}.ts`,
    `${path}.tsx`,
    `${path}/index.ts`,
    `${path}/index.tsx`,
  ]) {
    const absolute = join(SRC_ROOT, candidate);
    if (existsSync(absolute) && statSync(absolute).isFile()) return candidate;
  }
  return null;
}

function readSource(path: string): SourceFile {
  return { path, source: readFileSync(join(SRC_ROOT, path), "utf8") };
}

function reachableFiles(): SourceFile[] {
  const seen = new Set<string>();
  const queue: string[] = [...ENTRY_FILES];
  const files: SourceFile[] = [];

  while (queue.length > 0) {
    const path = queue.shift()!;
    if (seen.has(path)) continue;
    seen.add(path);
    if (!/\.(?:ts|tsx)$/.test(path)) continue;

    const file = readSource(path);
    files.push(file);
    for (const match of file.source.matchAll(IMPORT_SPECIFIER)) {
      const specifier = match[1];
      if (specifier === undefined || specifier.startsWith("@/pages/")) continue;
      const target = resolveSpecifier(specifier, path);
      if (target === null) continue;
      const resolved = resolveFile(target);
      if (resolved !== null && !seen.has(resolved)) queue.push(resolved);
    }
  }

  return files;
}

const REACHABLE = reachableFiles();

function isMobileSurface(file: SourceFile): boolean {
  return file.path.split("/").includes("mobile") || file.path === "components/ui/sheet.tsx";
}

function forbiddenHeightViolations(files: readonly SourceFile[]): string[] {
  return files.flatMap((file) => {
    if (!file.path.split("/").includes("mobile")) return [];
    return FORBIDDEN_HEIGHT.test(file.source)
      ? [`${file.path}: ${FORBIDDEN_HEIGHT.exec(file.source)?.[0] ?? "height"}`]
      : [];
  });
}

function rawHeightViolations(files: readonly SourceFile[]): string[] {
  return files.flatMap((file) => {
    if (!isMobileSurface(file)) return [];
    const allowed = new Set(ALLOWED_RAW_HEIGHTS.get(file.path) ?? []);
    return [...file.source.matchAll(RAW_HEIGHT)].flatMap((match) => {
      const value = match[1]?.trim() ?? "";
      if (value.endsWith("em") && !value.endsWith("rem")) return [];
      return allowed.has(value) ? [] : [`${file.path}: h-[${value}]`];
    });
  });
}

function sourceOf(path: string): string {
  return readSource(path).source;
}

describe("height budget: forbidden tokens", () => {
  test("the reachable mobile tree has no visual h-11, size-11 or h-44", () => {
    expect(forbiddenHeightViolations(REACHABLE)).toEqual([]);
  });

  test("the scanner flags every forbidden token on mobile files", () => {
    expect(
      forbiddenHeightViolations([
        {
          path: "features/trade/mobile/panel.tsx",
          source: '<div className="h-44 min-h-44 max-h-44" />',
        },
        {
          path: "features/trade/mobile/field.tsx",
          source: '<div className="h-11! min-h-11! max-h-11!" />',
        },
        {
          path: "features/trade/mobile/action.tsx",
          source: '<div className="size-11" />',
        },
      ]),
    ).toHaveLength(3);
  });

  test("raw 44 is never a visual height on the reachable mobile tree", () => {
    const visual = REACHABLE.filter((file) => file.path.split("/").includes("mobile")).flatMap(
      (file) =>
        Array.from(file.source.matchAll(RAW_44_HEIGHT), (match) => `${file.path}: ${match[0]}`),
    );
    expect(visual).toEqual([]);
  });

  test("control primitives keep their visual height off 44", () => {
    for (const path of [
      "components/ui/button.tsx",
      "components/ui/tabs.tsx",
      "components/ui/segmented.tsx",
      "components/ui/input.tsx",
      "components/ui/native-select.tsx",
      "components/ui/toggle.tsx",
    ]) {
      const source = sourceOf(path);
      expect(source).not.toMatch(FORBIDDEN_HEIGHT);
      expect(source).not.toContain("44px");
    }
  });

  test("desktop files are out of scope", () => {
    const desktop: SourceFile[] = [
      {
        path: "features/trade/desktop/panel.tsx",
        source: '<div className="h-44 h-11! h-[9rem]" />',
      },
    ];
    expect(forbiddenHeightViolations(desktop)).toEqual([]);
    expect(rawHeightViolations(desktop)).toEqual([]);
  });
});

describe("height budget: raw heights", () => {
  test("every fixed height in the reachable mobile surface is sanctioned", () => {
    expect(rawHeightViolations(REACHABLE)).toEqual([]);
  });

  test("the nav height is a token no taller than the 4rem budget", () => {
    const nav = sourceOf("layouts/mobile/mobile-bottom-nav.tsx");
    expect(nav).toContain("h-(--nav-h)");
    expect(nav).not.toMatch(RAW_HEIGHT);

    const token = /--nav-h:\s*([\d.]+)rem/.exec(sourceOf("styles/tokens.scale.css"));
    expect(token).not.toBeNull();
    expect(Number(token![1])).toBeLessThanOrEqual(4);
  });

  test("the order form sanctions the compact visual ladder and never 44", () => {
    const values = (path: string): string[] =>
      [...sourceOf(path).matchAll(RAW_HEIGHT)].map((match) => match[1]?.trim() ?? "");
    const ladders = [
      ["features/trade/mobile/order-form/order-form-shared.tsx", ["32px", "36px", "40px"]],
      ["features/trade/mobile/order-form/quick-order-fields.tsx", ["36px"]],
      ["features/trade/mobile/order-form/quick-order-summary.tsx", ["48px"]],
      ["features/trade/mobile/order-form/risk-section.tsx", ["40px"]],
      ["features/trade/mobile/order-form/tp-sl-editor.tsx", ["40px"]],
      ["features/trade/mobile/order-form/leverage-sheet.tsx", ["48px"]],
    ] as const;

    for (const [path, ladder] of ladders) {
      const heights = values(path);
      for (const step of ladder) expect(heights).toContain(step);
      expect(heights).not.toContain("44px");
    }
  });

  test("the raw height allowlist carries no 44px visual step", () => {
    for (const values of ALLOWED_RAW_HEIGHTS.values()) {
      expect(values).not.toContain("44px");
    }
  });

  test("the allowlist is exercised by controls, sheet and chart detail", () => {
    const values = (path: string): string[] =>
      [...sourceOf(path).matchAll(RAW_HEIGHT)].map((match) => match[1]?.trim() ?? "");

    expect(values("features/asset-detail/mobile/mobile-chart-toolbar.tsx")).toContain("2.125rem");
    expect(values("components/ui/sheet.tsx")).toContain("100dvh");
    expect(values("features/asset-detail/mobile/mobile-chart-panel.tsx")).toEqual(
      expect.arrayContaining(["40dvh", "58dvh"]),
    );
  });

  test("the book row height stays 1.25rem", () => {
    expect(sourceOf("features/trade/mobile/mobile-orderbook.tsx")).toContain(
      'const BOOK_ROW_HEIGHT = "1.25rem"',
    );
  });

  test("an unsanctioned mobile height is flagged", () => {
    expect(
      rawHeightViolations([
        { path: "features/trade/mobile/panel.tsx", source: '<div className="h-[9rem]" />' },
      ]),
    ).toEqual(["features/trade/mobile/panel.tsx: h-[9rem]"]);
  });
});

describe("height budget: chart and form tokens", () => {
  const HOST = sourceOf("features/asset-detail/mobile/mobile-asset-detail.tsx");
  const PANEL = sourceOf("features/asset-detail/mobile/mobile-chart-panel.tsx");
  const QUICK = sourceOf("features/trade/mobile/order-form/quick-order-fields.tsx");
  const QUICK_SUMMARY = sourceOf("features/trade/mobile/order-form/quick-order-summary.tsx");

  test("the root chart host is a shrink-0 min-h-0 frame with no viewport height", () => {
    const start = HOST.indexOf('key="chart-host"');
    const hostBlock = HOST.slice(start, HOST.indexOf("{chart}", start));
    expect(start).toBeGreaterThan(-1);
    expect(hostBlock).toContain("data-chart-host");
    expect(hostBlock).toContain("shrink-0");
    expect(hostBlock).toContain("min-h-0");
    expect(hostBlock).not.toContain("flex-1");
    expect(hostBlock).not.toContain("dvh");
    expect(hostBlock).not.toContain("h-[");
  });

  test("the chart panel clamps the root media height and keeps the detail viewport height", () => {
    expect(PANEL).toContain(
      'chartMode === "detail" ? "h-[58dvh]" : "h-[40dvh] min-h-[15rem] max-h-[22.5rem]"',
    );
    expect(PANEL).not.toMatch(/chartMode === "detail" \? "h-full/);
  });

  test("the quick order keeps its visual heights compact and owns a hit layer", () => {
    expect(QUICK).toContain("hit-area");
    expect(QUICK).toContain("h-[36px]");
    expect(QUICK).not.toContain("[--control-h:2.75rem]");
    expect(QUICK_SUMMARY).toContain("hit-area");
    expect(QUICK_SUMMARY).toContain("h-[48px]");
  });
});
