/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, posix } from "node:path";
import { fileURLToPath } from "node:url";

const SRC_ROOT = fileURLToPath(new URL("..", import.meta.url));

interface SourceFile {
  /** Path relative to `src`, using forward slashes. */
  readonly path: string;
  readonly source: string;
}

interface ImportRef {
  readonly file: string;
  readonly line: number;
  readonly specifier: string;
  /** Resolved path relative to `src`; null for bare package imports. */
  readonly target: string | null;
}

interface Violation {
  readonly file: string;
  readonly line: number;
  readonly specifier: string;
  readonly reason: string;
}

const IMPORT_SPECIFIER = /\b(?:from|import|require)\s*\(?\s*["']([^"']+)["']/g;
const ROUTE_MANIFEST_IMPORT = /^(?:\.\/route-manifest|@\/lib\/route-manifest)$/;
const SHARED_FEATURE_DIR = /^features\/[^/]+\/(?:components|hooks|lib|utils|model)\//;
const FEATURE_VARIANT_TARGET = /^features\/[^/]+\/(?:desktop|mobile)(?:\/|$)/;

/** Blanks comments without moving a single character, so line numbers survive. */
function stripComments(source: string): string {
  return source.replaceAll(
    /("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`|\/\*[\s\S]*?\*\/|\/\/[^\n]*)/g,
    (token) =>
      token.startsWith("/*") || token.startsWith("//") ? token.replaceAll(/[^\n]/g, " ") : token,
  );
}

function lineAt(source: string, index: number): number {
  let line = 1;
  for (let cursor = 0; cursor < index; cursor += 1) {
    if (source.codePointAt(cursor) === 10) line += 1;
  }
  return line;
}

function resolveTarget(specifier: string, fromFile: string): string | null {
  if (specifier.startsWith("@/")) return posix.normalize(specifier.slice(2));
  if (specifier === "." || specifier.startsWith("./") || specifier.startsWith("../")) {
    return posix.normalize(posix.join(posix.dirname(fromFile), specifier));
  }
  return null;
}

function importsOf(file: SourceFile): ImportRef[] {
  const source = stripComments(file.source);
  return [...source.matchAll(IMPORT_SPECIFIER)].flatMap((match) => {
    const specifier = match[1];
    if (specifier === undefined) return [];
    return [
      {
        file: file.path,
        line: lineAt(source, match.index ?? 0),
        specifier,
        target: resolveTarget(specifier, file.path),
      },
    ];
  });
}

function within(target: string, directory: string): boolean {
  return target === directory || target.startsWith(`${directory}/`);
}

function boundaryViolation(ref: ImportRef): Violation | null {
  const { file, line, specifier, target } = ref;
  if (target === null) return null;

  if (file.startsWith("layouts/desktop/") && within(target, "layouts/mobile")) {
    return { file, line, specifier, reason: "desktop layout cannot import the mobile layout" };
  }
  if (file.startsWith("layouts/mobile/") && within(target, "layouts/desktop")) {
    return { file, line, specifier, reason: "mobile layout cannot import the desktop layout" };
  }

  const variant = /^features\/([^/]+)\/(desktop|mobile)\//.exec(file);
  if (variant !== null) {
    const feature = variant[1];
    const own = variant[2];
    const other = own === "desktop" ? "mobile" : "desktop";
    if (within(target, `features/${feature}/${other}`)) {
      return {
        file,
        line,
        specifier,
        reason: `${own} feature code cannot import the ${other} variant`,
      };
    }
  }

  if (SHARED_FEATURE_DIR.test(file) && FEATURE_VARIANT_TARGET.test(target)) {
    return {
      file,
      line,
      specifier,
      reason: "shared feature code cannot import a desktop or mobile variant",
    };
  }

  if (
    file.startsWith("components/overlays/") &&
    (within(target, "features") || within(target, "layouts"))
  ) {
    return { file, line, specifier, reason: "overlays cannot import features or layouts" };
  }

  if (file.startsWith("lib/form-factor/")) {
    const forbidden = ["layouts", "components/overlays", "features"].find((directory) =>
      within(target, directory),
    );
    if (forbidden !== undefined) {
      return { file, line, specifier, reason: `form-factor cannot import ${forbidden}` };
    }
  }

  return null;
}

/** The route table is derived from the manifest; routes.ts may not grow its own table. */
function routeSourceViolations(files: readonly SourceFile[]): Violation[] {
  const byPath = new Map<string, SourceFile>(
    files.map((file): [string, SourceFile] => [file.path, file]),
  );
  const routes = byPath.get("lib/routes.ts");
  if (routes === undefined) return [];

  const manifestImport = importsOf(routes).find((ref) => ROUTE_MANIFEST_IMPORT.test(ref.specifier));
  if (manifestImport === undefined) {
    return [
      {
        file: routes.path,
        line: 1,
        specifier: "./route-manifest",
        reason: "routes must be resolved from the route manifest",
      },
    ];
  }

  const manifest = byPath.get("lib/route-manifest.ts");
  if (manifest === undefined) {
    return [
      {
        file: routes.path,
        line: manifestImport.line,
        specifier: manifestImport.specifier,
        reason: "route manifest is missing",
      },
    ];
  }

  const source = stripComments(manifest.source);
  const exportsManifest =
    /\bexport\s+(?:const|let|var)\s+ROUTE_MANIFEST\b/.test(source) ||
    /\bexport\s*\{[^}]*\bROUTE_MANIFEST\b[^}]*\}/.test(source);
  if (!exportsManifest) {
    return [
      {
        file: routes.path,
        line: manifestImport.line,
        specifier: manifestImport.specifier,
        reason: "route manifest does not export ROUTE_MANIFEST",
      },
    ];
  }

  return [];
}

function findViolations(files: readonly SourceFile[]): Violation[] {
  const boundary = files.flatMap((file) =>
    importsOf(file).flatMap((ref) => {
      const violation = boundaryViolation(ref);
      return violation === null ? [] : [violation];
    }),
  );
  return [...boundary, ...routeSourceViolations(files)];
}

function formatViolation(violation: Violation): string {
  return `${violation.file}:${violation.line} -> ${violation.specifier} (${violation.reason})`;
}

function violationsOf(files: readonly SourceFile[]): string[] {
  return findViolations(files).map(formatViolation);
}

function collectSourceFiles(directory: string, prefix: string): SourceFile[] {
  return readdirSync(directory)
    .sort()
    .flatMap((entry) => {
      // Only the top-level test tree is out of scope; feature-local tests are source too.
      if (prefix === "" && entry === "test") return [];
      const absolute = join(directory, entry);
      const path = prefix === "" ? entry : `${prefix}/${entry}`;
      if (statSync(absolute).isDirectory()) return collectSourceFiles(absolute, path);
      if (!/\.(?:ts|tsx)$/.test(entry)) return [];
      return [{ path, source: readFileSync(absolute, "utf8") }];
    });
}

const SOURCE_TREE = collectSourceFiles(SRC_ROOT, "");

describe("presentation boundaries: fixtures", () => {
  test("rule 1 flags desktop <-> mobile layouts and allows shared imports", () => {
    const leaks = violationsOf([
      {
        path: "layouts/desktop/shell.tsx",
        source: 'import { MobileShell } from "@/layouts/mobile/shell";',
      },
      {
        path: "layouts/mobile/shell.tsx",
        source: 'import { DesktopShell } from "../desktop/shell";',
      },
      {
        path: "layouts/desktop/header.tsx",
        source: 'import { Button } from "@/components/ui/button";',
      },
    ]);

    expect(leaks).toHaveLength(2);
    expect(leaks[0]).toContain("layouts/desktop/shell.tsx:1");
    expect(leaks[0]).toContain("@/layouts/mobile/shell");
    expect(leaks[1]).toContain("layouts/mobile/shell.tsx:1");
    expect(leaks[1]).toContain("../desktop/shell");
  });

  test("rule 2 flags a feature's desktop variant importing its sibling mobile variant", () => {
    const leaks = violationsOf([
      {
        path: "features/trade/desktop/panel.tsx",
        source: 'import { MobilePanel } from "@/features/trade/mobile/panel";',
      },
      {
        path: "features/trade/mobile/panel.tsx",
        source: 'import { DesktopPanel } from "@/features/trade/desktop/panel";',
      },
      {
        path: "features/trade/desktop/panel.tsx",
        source: 'import { WhaleMobile } from "@/features/whales/mobile/panel";',
      },
    ]);

    expect(leaks).toHaveLength(2);
    expect(leaks[0]).toContain("features/trade/desktop/panel.tsx:1");
    expect(leaks[0]).toContain("@/features/trade/mobile/panel");
    expect(leaks[1]).toContain("features/trade/mobile/panel.tsx:1");
    expect(leaks[1]).toContain("@/features/trade/desktop/panel");
  });

  test("rule 3 flags shared feature code importing any feature variant", () => {
    const leaks = violationsOf([
      {
        path: "features/trade/components/chart.tsx",
        source: 'import { DesktopChart } from "@/features/trade/desktop/chart";',
      },
      {
        path: "features/trade/hooks/use-panel.ts",
        source: 'const panel = await import("@/features/whales/mobile/panel");',
      },
      {
        path: "features/trade/lib/format.ts",
        source: 'import { formatPrice } from "@/features/trade/lib/format-price";',
      },
    ]);

    expect(leaks).toHaveLength(2);
    expect(leaks[0]).toContain("features/trade/components/chart.tsx:1");
    expect(leaks[0]).toContain("@/features/trade/desktop/chart");
    expect(leaks[1]).toContain("features/trade/hooks/use-panel.ts:1");
    expect(leaks[1]).toContain("@/features/whales/mobile/panel");
  });

  test("rule 4 flags overlays importing features or layouts", () => {
    const leaks = violationsOf([
      {
        path: "components/overlays/modal.tsx",
        source: [
          'import { Chart } from "@/features/chart/components/chart";',
          'import { MainLayout } from "@/layouts/main-layout";',
          'import { Button } from "@/components/ui/button";',
        ].join("\n"),
      },
    ]);

    expect(leaks).toHaveLength(2);
    expect(leaks[0]).toContain("components/overlays/modal.tsx:1");
    expect(leaks[0]).toContain("@/features/chart/components/chart");
    expect(leaks[1]).toContain("components/overlays/modal.tsx:2");
    expect(leaks[1]).toContain("@/layouts/main-layout");
  });

  test("rule 5 flags form-factor importing layouts, overlays or features", () => {
    const leaks = violationsOf([
      {
        path: "lib/form-factor/detect.ts",
        source: [
          'import { MainLayout } from "@/layouts/main-layout";',
          'import { Modal } from "@/components/overlays/modal";',
          'import { useTrade } from "@/features/trade/hooks/use-trade";',
          'import { isTouch } from "@/lib/form-factor/is-touch";',
        ].join("\n"),
      },
    ]);

    expect(leaks).toHaveLength(3);
    expect(leaks[0]).toContain("lib/form-factor/detect.ts:1");
    expect(leaks[0]).toContain("@/layouts/main-layout");
    expect(leaks[1]).toContain("lib/form-factor/detect.ts:2");
    expect(leaks[1]).toContain("@/components/overlays/modal");
    expect(leaks[2]).toContain("lib/form-factor/detect.ts:3");
    expect(leaks[2]).toContain("@/features/trade/hooks/use-trade");
  });

  test("rule 6 accepts a manifest-driven route table", () => {
    expect(
      violationsOf([
        {
          path: "lib/routes.ts",
          source:
            'import { ROUTE_MANIFEST } from "./route-manifest";\nexport const ROUTES = ROUTE_MANIFEST;',
        },
        {
          path: "lib/route-manifest.ts",
          source: 'export const ROUTE_MANIFEST = [{ path: "/" }] as const;',
        },
      ]),
    ).toEqual([]);
  });

  test("rule 6 flags a missing import, missing manifest, or missing definitions", () => {
    const missingImport = violationsOf([
      { path: "lib/routes.ts", source: 'import { other } from "@/lib/other";' },
    ]);
    const missingManifest = violationsOf([
      {
        path: "lib/routes.ts",
        source: 'import { ROUTE_MANIFEST } from "@/lib/route-manifest";',
      },
    ]);
    const missingDefinitions = violationsOf([
      {
        path: "lib/routes.ts",
        source: 'import { ROUTE_MANIFEST } from "./route-manifest";',
      },
      { path: "lib/route-manifest.ts", source: "export const PAGES = [];" },
    ]);

    expect(missingImport).toHaveLength(1);
    expect(missingImport[0]).toContain("lib/routes.ts:1");
    expect(missingManifest).toHaveLength(1);
    expect(missingManifest[0]).toContain("@/lib/route-manifest");
    expect(missingDefinitions).toHaveLength(1);
    expect(missingDefinitions[0]).toContain("./route-manifest");
  });

  test("comments and strings mentioning a boundary are not violations", () => {
    expect(
      violationsOf([
        {
          path: "layouts/desktop/shell.tsx",
          source: [
            '// never import "@/layouts/mobile/shell"',
            'const note = "keep @/layouts/mobile out";',
            "/* @/layouts/mobile/shell */",
          ].join("\n"),
        },
      ]),
    ).toEqual([]);
  });
});

describe("presentation boundaries: src tree", () => {
  test("collects source without src/test and satisfies every boundary", () => {
    expect(SOURCE_TREE.length).toBeGreaterThan(0);
    expect(SOURCE_TREE.some((file) => file.path.startsWith("test/"))).toBe(false);
    expect(findViolations(SOURCE_TREE).map(formatViolation)).toEqual([]);
  });
});
