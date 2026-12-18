/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SRC_ROOT = fileURLToPath(new URL("..", import.meta.url));

interface SourceFile {
  readonly path: string;
  readonly source: string;
}

function productionMobileFiles(): SourceFile[] {
  const collect = (directory: string, prefix: string): SourceFile[] =>
    readdirSync(directory)
      .sort()
      .flatMap((entry) => {
        const absolute = join(directory, entry);
        const path = prefix === "" ? entry : `${prefix}/${entry}`;
        if (statSync(absolute).isDirectory()) return collect(absolute, path);
        if (!/\.(?:ts|tsx)$/.test(entry) || entry.includes(".test.")) return [];
        if (!path.includes("/mobile/")) return [];
        return [{ path, source: readFileSync(absolute, "utf8") }];
      });
  return collect(SRC_ROOT, "");
}

const IMPORT_SPECIFIER = /\b(?:from|import|require)\s*\(?\s*["']([^"']+)["']/g;

function desktopImports(files: readonly SourceFile[]): string[] {
  return files.flatMap((file) =>
    [...file.source.matchAll(IMPORT_SPECIFIER)].flatMap((match) => {
      const specifier = match[1];
      if (specifier === undefined) return [];
      return /(?:^@\/|^\.{1,2}\/|\/).*\/desktop(?:\/|$)/.test(specifier)
        ? [`${file.path} -> ${specifier}`]
        : [];
    }),
  );
}

describe("flat trade guards", () => {
  test("no production mobile import resolves through a desktop variant", () => {
    expect(desktopImports(productionMobileFiles())).toEqual([]);

    expect(
      desktopImports([
        {
          path: "features/trade/mobile/panel.tsx",
          source: 'import { DesktopPanel } from "@/features/trade/desktop/panel";',
        },
      ]),
    ).toEqual(["features/trade/mobile/panel.tsx -> @/features/trade/desktop/panel"]);
  });
});
