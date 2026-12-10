/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const TOUCHED = {
  sidePanel: "../components/side-panel.tsx",
  sidePanelParts: "../components/side-panel-region-parts.tsx",
  sidePanelTypes: "../components/side-panel-types.ts",
  orderHistoryTable: "../features/trade/components/order-history-table.tsx",
  whaleOrdersTab: "../features/whales/components/whale-coin-orders-tab.tsx",
  entryProof: "../features/whales/lib/entry-proof.ts",
  layoutStore: "../stores/use-layout-store.ts",
  dashboardGrid: "../features/asset-detail/components/dashboard-grid.tsx",
  orderRowKeys: "../core/utils/order-row-keys.ts",
  gridTypes: "../core/grid/types.ts",
  gridConstants: "../core/grid/constants.ts",
  gridCollision: "../core/grid/collision.ts",
  gridResizePush: "../core/grid/resize-push.ts",
  marketDataStore: "../stores/use-market-data-store.ts",
  marketStreamInit: "../lib/market-stream-init.ts",
  marketStreamPort: "../core/market-stream-port.ts",
} as const;

const ABSOLUTE = new Map<string, string>(
  Object.entries(TOUCHED).map(([name, path]): [string, string] => [
    name,
    fileURLToPath(new URL(path, import.meta.url)),
  ]),
);

const SHELL = [
  "../components/app-side-panel-context.ts",
  "../components/app-side-panel.tsx",
  "../components/connect-wallet-dialog.tsx",
  "../components/header-utility-actions.tsx",
  "../components/user-nav.tsx",
  "../hooks/account-view.ts",
  "../layouts/main-layout.tsx",
  "../lib/shell-slots.ts",
] as const;
const BY_PATH = new Map<string, string>(
  [...ABSOLUTE].map(([name, path]): [string, string] => [path, name]),
);
const SOURCES = new Map<string, string>(
  [...ABSOLUTE].map(([name, path]): [string, string] => [name, readFileSync(path, "utf8")]),
);

function specifiers(source: string): string[] {
  return [...source.matchAll(/\b(?:from|import)\s*["']([^"']+)["']/g)].map((match) => match[1]);
}

function resolveSpecifier(specifier: string, fromPath: string): string | null {
  if (specifier.startsWith("@/")) {
    return fileURLToPath(new URL(`../${specifier.slice(2)}`, import.meta.url));
  }
  if (specifier.startsWith(".")) {
    return fileURLToPath(new URL(specifier, pathToFileURL(fromPath)));
  }
  return null;
}

function targetName(basePath: string): string | null {
  for (const extension of ["", ".ts", ".tsx", "/index.ts", "/index.tsx"]) {
    const name = BY_PATH.get(`${basePath}${extension}`);
    if (name !== undefined) return name;
  }
  return null;
}

const EDGES = new Map<string, Set<string>>();
for (const [name, source] of SOURCES) {
  const fromPath = ABSOLUTE.get(name);
  const targets = new Set<string>();
  if (fromPath !== undefined) {
    for (const specifier of specifiers(source)) {
      const basePath = resolveSpecifier(specifier, fromPath);
      if (basePath === null) continue;
      const target = targetName(basePath);
      if (target !== null && target !== name) targets.add(target);
    }
  }
  EDGES.set(name, targets);
}

function importsOf(name: string): string[] {
  return specifiers(SOURCES.get(name) ?? "");
}

function targetsOf(name: string): Set<string> {
  return EDGES.get(name) ?? new Set();
}

const SRC_ROOT = fileURLToPath(new URL("..", import.meta.url));

function collectSourceFiles(directory: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) files.push(...collectSourceFiles(path));
    else if (/\.(ts|tsx)$/.test(path) && !/\.(test|spec)\.(ts|tsx)$/.test(path)) files.push(path);
  }
  return files;
}

function layerImports(
  layer: "lib" | "stores",
): { readonly file: string; readonly specifier: string }[] {
  return collectSourceFiles(join(SRC_ROOT, layer)).flatMap((file) =>
    specifiers(readFileSync(file, "utf8")).map((specifier) => ({ file, specifier })),
  );
}

function layerEdge(specifier: string, fromPath: string): string | null {
  if (specifier.startsWith("@/")) return join(SRC_ROOT, specifier.slice(2));
  if (specifier.startsWith(".")) return resolve(dirname(fromPath), specifier);
  return null;
}

function inLayer(path: string, layer: "features" | "lib" | "stores"): boolean {
  const relativePath = relative(SRC_ROOT, path);
  return relativePath === layer || relativePath.startsWith(`${layer}/`);
}

function layerViolations(
  layer: "lib" | "stores",
  forbidden: readonly ("features" | "lib" | "stores")[],
): string[] {
  return layerImports(layer)
    .filter(({ file, specifier }) => {
      const target = layerEdge(specifier, file);
      return target !== null && forbidden.some((entry) => inLayer(target, entry));
    })
    .map(({ file, specifier }) => `${relative(SRC_ROOT, file)} -> ${specifier}`);
}

describe("architecture: the untangled import graph", () => {
  test("no two touched modules import each other", () => {
    const names = [...SOURCES.keys()];
    const loops: string[] = [];

    for (const [index, left] of names.entries()) {
      for (const right of names.slice(index + 1)) {
        if (targetsOf(left).has(right) && targetsOf(right).has(left)) {
          loops.push(`${left} <-> ${right}`);
        }
      }
    }

    expect(loops).toEqual([]);
  });

  test("the layout store imports no feature module", () => {
    expect(
      importsOf("layoutStore").filter((specifier) => specifier.startsWith("@/features/")),
    ).toEqual([]);
  });

  test("trade history no longer reaches into whales", () => {
    expect(
      importsOf("orderHistoryTable").filter((specifier) => specifier.includes("/features/whales/")),
    ).toEqual([]);
  });

  test("order row keys are owned by core", () => {
    expect(importsOf("orderHistoryTable")).toContain("@/core/utils/order-row-keys");
    expect(importsOf("entryProof")).toContain("@/core/utils/order-row-keys");
  });

  test("the region parts import the panel contract, not the panel", () => {
    const imports = importsOf("sidePanelParts");

    expect(imports).toContain("@/components/side-panel-types");
    expect(imports).not.toContain("@/components/side-panel");
  });

  test("the shell imports no feature module", () => {
    const leaks: string[] = [];

    for (const path of SHELL) {
      const source = readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");
      for (const specifier of specifiers(source)) {
        if (specifier.startsWith("@/features/")) leaks.push(`${path} -> ${specifier}`);
      }
    }

    expect(leaks).toEqual([]);
  });

  test("no store module imports a feature module", () => {
    expect(layerViolations("stores", ["features"])).toEqual([]);
  });

  test("no lib module imports a store or a feature", () => {
    expect(layerViolations("lib", ["stores", "features"])).toEqual([]);
  });

  test("the market data store depends on the port, not a feature", () => {
    const imports = importsOf("marketDataStore");

    expect(imports).toContain("@/core/market-stream-port");
    expect(imports.filter((specifier) => specifier.startsWith("@/features/"))).toEqual([]);
  });

  test("the market stream boot is a pure composition module", () => {
    const imports = importsOf("marketStreamInit");

    expect(imports).toContain("@/core/market-stream-port");
    expect(
      imports.filter(
        (specifier) => specifier.startsWith("@/stores/") || specifier.startsWith("@/features/"),
      ),
    ).toEqual([]);
  });

  test("the market stream port is core-owned", () => {
    expect(
      importsOf("marketStreamPort").filter(
        (specifier) => specifier.startsWith("@/") || specifier.startsWith("."),
      ),
    ).toEqual([]);
  });
});
