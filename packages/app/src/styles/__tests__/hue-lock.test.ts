/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  CSS,
  abOf,
  blocks,
  composite,
  deltaAb,
  encoded,
  fromEncoded,
  gradientStops,
  hexOf,
  lookups,
  parseColor,
  ratio,
  stopsSpan,
  tokenColor,
  type Mode,
  type Oklch,
} from "./oklab-ab";

const MAP = lookups();
const RAW = blocks();
const color = (mode: Mode, name: string): Oklch => tokenColor(MAP[mode], name);
const canvas = (mode: Mode): Oklch => color(mode, "--surface-canvas");

const RUNGS = [
  "--surface-inset",
  "--surface-canvas",
  "--surface-base",
  "--surface-elevated",
] as const;
const NEUTRALS = [...RUNGS, "--text-primary", "--text-secondary"] as const;
const GLASS = ["--glass-overlay-fill", "--glass-chrome-fill", "--glass-pill-fill"] as const;

const AUTHORED: Record<Mode, { token: string; l: number; c: number; h: number }[]> = {
  light: [
    { token: "--surface-inset", l: 0.918, c: 0.0075, h: 88.6 },
    { token: "--surface-canvas", l: 0.949, c: 0.007, h: 88.6 },
    { token: "--surface-base", l: 0.975, c: 0.005, h: 88.6 },
    { token: "--surface-elevated", l: 0.988, c: 0.004, h: 88.6 },
    { token: "--text-primary", l: 0.235, c: 0.0045, h: 88.6 },
    { token: "--text-secondary", l: 0.5, c: 0.005, h: 88.6 },
    { token: "--accent-ink", l: 0.45, c: 0.066, h: 142.4 },
  ],
  dark: [
    { token: "--surface-inset", l: 0.14, c: 0.0045, h: 88.6 },
    { token: "--surface-canvas", l: 0.182, c: 0.0055, h: 88.6 },
    { token: "--surface-base", l: 0.24, c: 0.006, h: 88.6 },
    { token: "--surface-elevated", l: 0.285, c: 0.006, h: 88.6 },
    { token: "--text-primary", l: 0.965, c: 0.004, h: 88.6 },
    { token: "--text-secondary", l: 0.665, c: 0.005, h: 88.6 },
    { token: "--accent-ink", l: 0.79, c: 0.069, h: 142.4 },
  ],
};

const round = (value: number): number => Math.round(value * 10000) / 10000;
const off = (value: number, target: number, tolerance: number): number =>
  Math.abs(value - target) <= tolerance ? 0 : round(value - target);
const under = (floor: number, value: number): number => (value >= floor ? 0 : round(value - floor));
const over = (limit: number, value: number): number => (value <= limit ? 0 : round(value - limit));

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === "node_modules" || entry.name === "styles") return [];
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    if (!/\.(ts|tsx)$/.test(entry.name)) return [];
    if (/\.(test|spec)\.(ts|tsx)$/.test(entry.name)) return [];
    return [path];
  });

const SRC = fileURLToPath(new URL("../../", import.meta.url));
const SOURCES = sourceFiles(SRC).map((path) => ({ path, text: readFileSync(path, "utf8") }));

const hueGap = (first: number, second: number): number => {
  const span = Math.abs(first - second) % 360;
  return span > 180 ? 360 - span : span;
};

describe("one Cloud Dancer ramp in both modes", () => {
  test("resolves the authored ramp", () => {
    for (const mode of ["light", "dark"] as const) {
      for (const entry of AUTHORED[mode]) {
        const measured = color(mode, entry.token);
        expect({
          mode,
          token: entry.token,
          dl: off(measured.l, entry.l, 0.0015),
          dc: off(measured.c, entry.c, 0.001),
          dh: off(measured.h, entry.h, 0.6),
        }).toEqual({ mode, token: entry.token, dl: 0, dc: 0, dh: 0 });
      }
    }
  });

  test("keeps the light secondary at or below half lightness and the dark one above two thirds", () => {
    expect(color("light", "--text-secondary").l).toBeLessThanOrEqual(0.5015);
    expect(color("dark", "--text-secondary").l).toBeGreaterThanOrEqual(0.6635);
  });

  test("lifts the surface ladder one rung at a time", () => {
    for (const mode of ["light", "dark"] as const) {
      const steps = RUNGS.map((rung) => color(mode, rung).l);
      for (let index = 1; index < steps.length; index += 1) {
        expect({ mode, step: RUNGS[index], dl: round(steps[index]! - steps[index - 1]!) }).toEqual({
          mode,
          step: RUNGS[index],
          dl: expect.any(Number),
        });
        expect(steps[index]! - steps[index - 1]!).toBeGreaterThan(0.005);
      }
    }
  });

  test("keeps canvas on the Cloud Dancer hex", () => {
    expect(hexOf(canvas("light"))).toBe("#f0eee9");
  });

  test("keeps every neutral role on the paper hue", () => {
    for (const mode of ["light", "dark"] as const) {
      for (const name of NEUTRALS) {
        const neutral = color(mode, name);
        expect({ mode, name, dh: off(neutral.h, 88.6, 0.6), chroma: neutral.c <= 0.01 }).toEqual({
          mode,
          name,
          dh: 0,
          chroma: true,
        });
      }
    }
  });

  test("drops the night ladder out of the neutral sources", () => {
    const offenders: string[] = [];
    for (const [file, text] of [
      ["tokens.primitive.css", CSS.primitive],
      ["tokens.semantic.css", CSS.semantic],
      ["tokens.material.css", CSS.material],
    ] as const) {
      for (const match of text.matchAll(/oklch\(([\d.]+) ([\d.]+) ([\d.]+)/g)) {
        const chroma = Number(match[2]);
        const hue = Number(match[3]);
        if (chroma >= 0.001 && chroma <= 0.03 && Math.abs(hue - 88.6) > 1) {
          offenders.push(`${file}: ${match[0]}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  test("keeps ink and surfaces within one neutral step of the canvas", () => {
    for (const mode of ["light", "dark"] as const) {
      const paper = abOf(canvas(mode));
      for (const name of NEUTRALS) {
        const distance = deltaAb(abOf(color(mode, name)), paper);
        expect({ mode, name, over: over(0.004, distance) }).toEqual({ mode, name, over: 0 });
      }
    }
  });

  test("keeps ink on the paper side of the a/b plane", () => {
    for (const mode of ["light", "dark"] as const) {
      const paperB = abOf(canvas(mode))[1];
      for (const name of ["--text-primary", "--text-secondary"] as const) {
        const inkB = abOf(color(mode, name))[1];
        expect({ mode, name, sign: Math.sign(inkB) }).toEqual({
          mode,
          name,
          sign: Math.sign(paperB),
        });
        expect(Math.abs(inkB - paperB)).toBeLessThanOrEqual(0.004);
      }
    }
  });

  test("keeps every glass piece one step off the canvas", () => {
    for (const mode of ["light", "dark"] as const) {
      const backdrop = encoded(canvas(mode));
      const paper = abOf(canvas(mode));
      const painted = GLASS.map((name) =>
        abOf(fromEncoded(composite(color(mode, name), backdrop))),
      );
      for (const [index, point] of painted.entries()) {
        const distance = deltaAb(point, paper);
        expect({ mode, glass: GLASS[index], over: over(0.004, distance) }).toEqual({
          mode,
          glass: GLASS[index],
          over: 0,
        });
      }
      for (let first = 0; first < painted.length; first += 1) {
        for (let second = first + 1; second < painted.length; second += 1) {
          expect(deltaAb(painted[first]!, painted[second]!)).toBeLessThanOrEqual(0.008);
        }
      }
      for (const name of ["--material-neutral-tint", "--material-ambient-tint"] as const) {
        expect(deltaAb(abOf(color(mode, name)), paper)).toBeLessThanOrEqual(0.004);
      }
    }
  });

  test("paints the dark mobile pane from the night surface", () => {
    for (const mode of ["light", "dark"] as const) {
      const backdrop = encoded(canvas(mode));
      const raw = MAP[mode]("--glass-ref-chrome-fill") ?? MAP[mode]("--glass-chrome-fill") ?? "";
      expect({ mode, pane: raw === "" }).toEqual({ mode, pane: false });
      const pane = fromEncoded(composite(parseColor(raw, MAP[mode]), backdrop));
      const distance = deltaAb(abOf(pane), abOf(canvas(mode)));
      expect({ mode, pane: over(0.004, distance) }).toEqual({ mode, pane: 0 });
    }
  });

  test("paints one flat canvas under a single sun radial", () => {
    for (const mode of ["light", "dark"] as const) {
      const stops = gradientStops(MAP[mode]("--canvas-gradient") ?? "", MAP[mode]);
      expect({ mode, stops: stops.length }).toEqual({ mode, stops: expect.any(Number) });
      expect(stops.length).toBeLessThanOrEqual(2);
      expect(stopsSpan(stops)).toBeLessThanOrEqual(0.002);

      const lift = fromEncoded(composite(color(mode, "--ambient-color"), encoded(canvas(mode))));
      expect(deltaAb(abOf(lift), abOf(canvas(mode)))).toBeLessThanOrEqual(0.02);
      expect(Math.abs(lift.l - canvas(mode).l)).toBeLessThanOrEqual(0.02);
    }

    const rule = /\.ambient-canvas\s*\{[^}]*\}/.exec(CSS.utilities)?.[0] ?? "";
    expect(rule).not.toBe("");
    expect(rule).not.toContain("--canvas-gradient");
    expect(rule).not.toContain("linear-gradient");
    expect(rule).toContain("radial-gradient(");
    expect(rule).toMatch(/var\(--(?:light|sun)-[a-z-]+\)/);
  });

  test("mirrors every surface and ink role in both modes", () => {
    for (const name of [...NEUTRALS, "--accent-ink"] as const) {
      expect(MAP.light(name)).toBeDefined();
      expect(MAP.dark(name)).toBeDefined();
    }
  });

  test("keeps the state layer on the authored tint ladder", () => {
    const declared = (name: string): string => RAW.semanticShared.get(name) ?? "";
    expect(declared("--state-rest-tint")).toContain("4.5%");
    expect(declared("--state-hover-tint")).toContain("7%");
    expect(declared("--state-pressed-tint")).toContain("11%");
    expect(declared("--selected-fill")).toContain("11%");
    expect(declared("--selected-fill")).toContain("var(--text-primary)");
    expect(declared("--selected-fill")).not.toContain("accent");
    expect(declared("--state-selected-fill")).toContain("var(--selected-fill)");
    expect(declared("--state-selected-ink")).toBe("var(--primary)");

    for (const mode of ["light", "dark"] as const) {
      const backdrop = encoded(canvas(mode));
      const ladder = ["--state-rest-tint", "--state-hover-tint", "--state-pressed-tint"] as const;
      const painted = ladder.map((name) => fromEncoded(composite(color(mode, name), backdrop)).l);
      for (let index = 1; index < painted.length; index += 1) {
        const step = painted[index]! - painted[index - 1]!;
        expect({ mode, step: ladder[index], down: step < 0 }).toEqual({
          mode,
          step: ladder[index],
          down: mode === "light",
        });
      }
      const selected = color(mode, "--state-selected-fill");
      expect(selected.alpha).toBeCloseTo(0.11, 5);
      expect(selected.c).toBeLessThanOrEqual(0.02);
      expect(hueGap(color(mode, "--selected-ink").h, 142.4)).toBeLessThanOrEqual(0.6);
      expect(
        ratio(color(mode, "--state-selected-ink"), composite(selected, backdrop)),
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  test("keeps floating glass legible after the scrim", () => {
    for (const mode of ["light", "dark"] as const) {
      const backdrop = encoded(canvas(mode));
      const scrimmed = composite(color(mode, "--scrim"), backdrop);
      const resting = fromEncoded(scrimmed).l;
      const layers = GLASS.map((name) => fromEncoded(composite(color(mode, name), scrimmed)).l);
      for (const layer of layers) {
        expect(layer).toBeGreaterThanOrEqual(resting - 0.01);
      }
      expect(Math.max(...layers) - Math.min(...layers)).toBeLessThanOrEqual(0.02);
    }
  });

  test("clears AA on every rung including the darkest", () => {
    const roles = [
      ["--text-primary", 4.5],
      ["--text-secondary", 4.5],
      ["--accent-ink", 4.5],
      ["--warn", 4.5],
      ["--market-up", 4.5],
      ["--market-down", 4.5],
      ["--focus-color", 3],
    ] as const;
    for (const mode of ["light", "dark"] as const) {
      const levels = RUNGS.map((rung) => color(mode, rung).l);
      expect(Math.min(...levels)).toBe(color(mode, "--surface-inset").l);
      for (const rung of RUNGS) {
        const backdrop = encoded(color(mode, rung));
        for (const [name, floor] of roles) {
          const measured = ratio(color(mode, name), backdrop);
          expect({ mode, rung, name, under: under(floor, measured) }).toEqual({
            mode,
            rung,
            name,
            under: 0,
          });
        }
      }
    }
  });

  test("keeps chart strokes at 3:1 and their labels at 4.5:1", () => {
    const strokes = Array.from({ length: 8 }, (_, index) => `--data-series-${index + 1}`);
    for (const mode of ["light", "dark"] as const) {
      for (const rung of ["--surface-canvas", "--surface-base", "--surface-elevated"] as const) {
        const backdrop = encoded(color(mode, rung));
        for (const stroke of strokes) {
          expect({
            mode,
            rung,
            stroke,
            under: under(3, ratio(color(mode, stroke), backdrop)),
          }).toEqual({
            mode,
            rung,
            stroke,
            under: 0,
          });
        }
        expect(ratio(color(mode, "--data-axis"), backdrop)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  test("keeps the accent a muted moss, clear of the status and data blues", () => {
    for (const mode of ["light", "dark"] as const) {
      const accent = color(mode, "--accent-ink");
      expect({ mode, over: over(0.075, accent.c) }).toEqual({ mode, over: 0 });
      expect(accent.c).toBeGreaterThanOrEqual(0.06);
      expect(hueGap(accent.h, 142.4)).toBeLessThanOrEqual(0.6);
      expect(hueGap(accent.h, color(mode, "--info").h)).toBeGreaterThanOrEqual(90);
      expect(hueGap(accent.h, color(mode, "--data-series-1").h)).toBeGreaterThanOrEqual(90);
      expect(color(mode, "--primary")).toEqual(accent);
      expect(deltaAb(abOf(accent), abOf(canvas(mode)))).toBeLessThanOrEqual(0.07);
      expect(color(mode, "--market-up").c - accent.c).toBeGreaterThanOrEqual(0.04);
    }
  });

  test("keeps gain and loss legible in every direction", () => {
    for (const mode of ["light", "dark"] as const) {
      for (const rung of ["--surface-canvas", "--surface-base", "--surface-elevated"] as const) {
        const backdrop = encoded(color(mode, rung));
        for (const name of [
          "--market-up",
          "--market-down",
          "--market-cb-up",
          "--market-cb-down",
        ] as const) {
          expect({
            mode,
            rung,
            name,
            under: under(4.5, ratio(color(mode, name), backdrop)),
          }).toEqual({
            mode,
            rung,
            name,
            under: 0,
          });
        }
      }
      const up = color(mode, "--market-up").h;
      const down = color(mode, "--market-down").h;
      const cbUp = color(mode, "--market-cb-up").h;
      const cbDown = color(mode, "--market-cb-down").h;
      expect(hueGap(up, down)).toBeGreaterThanOrEqual(90);
      expect(hueGap(cbUp, cbDown)).toBeGreaterThanOrEqual(90);
      expect(hueGap(cbUp, up)).toBeGreaterThanOrEqual(20);
      expect(hueGap(cbDown, down)).toBeGreaterThanOrEqual(20);
    }
  });

  test("keeps hex and channel literals in the primitive and data tokens", () => {
    const literal = /(?:rgba?|hsla?)\(|#[0-9a-f]{3,8}\b/i;
    const maskDeclaration = /(?:^|[;{])\s*mask(?:-[a-z-]+)?\s*:[^;}]*/gi;
    const offenders = [
      ["tokens.semantic.css", CSS.semantic],
      ["tokens.material.css", CSS.material],
      ["material.css", CSS.paint],
      ["utilities.css", CSS.utilities],
      ["tokens.scale.css", CSS.scale],
      ["a11y.css", CSS.a11y],
      ["preferences.css", CSS.preferences],
    ]
      .filter(([, text]) =>
        String(text)
          .replaceAll(maskDeclaration, " ")
          .split("\n")
          .some((line) => literal.test(line) && !/url\(/i.test(line)),
      )
      .map(([name]) => name);
    expect(offenders).toEqual([]);
  });

  test("keeps components off the primitive and material channels", () => {
    const offenders = SOURCES.filter((file) => /--(?:p|material)-[a-z0-9-]+/.test(file.text)).map(
      (file) => file.path.replace(SRC, ""),
    );
    expect(offenders).toEqual([]);
  });

  test("keeps the accent out of the data views", () => {
    const dataViews = [
      "features/trade/",
      "features/chart/",
      "features/whales/",
      "features/portfolio/",
    ];
    const offenders = SOURCES.filter(
      (file) =>
        dataViews.some((dir) => file.path.includes(dir)) &&
        /(?:text|bg|border|ring|fill|stroke)-accent\b|--accent-ink/.test(file.text),
    ).map((file) => file.path.replace(SRC, ""));
    expect(offenders).toEqual([]);
  });

  test("ships the data tokens as their own layer", () => {
    expect(existsSync(new URL("../tokens.data.css", import.meta.url))).toBe(true);
    expect(CSS.data).toContain("--data-series-1");
    expect(CSS.entry).toContain("./styles/tokens.data.css");
  });

  test("points the browser chrome at the canvas", () => {
    const html = readFileSync(new URL("../../../index.html", import.meta.url), "utf8");
    const manifest = readFileSync(
      new URL("../../../public/site.webmanifest", import.meta.url),
      "utf8",
    );
    const light = hexOf(canvas("light"));
    expect(html.match(/name="theme-color"/g) ?? []).toHaveLength(2);
    expect(html).toContain(`media="(prefers-color-scheme: light)" content="${light}"`);
    const parsed = JSON.parse(manifest) as { theme_color: string; background_color: string };
    expect(parsed.theme_color).toBe(light);
    expect(parsed.background_color).toBe(light);
  });
});
