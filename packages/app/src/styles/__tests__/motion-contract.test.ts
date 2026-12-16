/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { animateRoute, resetRouteMotionTokenCache } from "../../lib/motion/route-motion";

function read(name: string): string {
  return readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
}

const motion = read("tokens.motion.css");
const material = read("material.css");
const utilities = read("utilities.css");
const a11y = read("a11y.css");
const scale = read("tokens.scale.css");
const index = readFileSync(new URL("../../index.css", import.meta.url), "utf8");
const skeleton = readFileSync(new URL("../../components/ui/skeleton.tsx", import.meta.url), "utf8");
const region = readFileSync(new URL("../../components/region.tsx", import.meta.url), "utf8");

const STYLE_DIR = new URL("..", import.meta.url);
const sheets = readdirSync(STYLE_DIR)
  .filter((name) => name.endsWith(".css"))
  .map((name) => readFileSync(new URL(name, STYLE_DIR), "utf8"))
  .join("\n");

const KEYFRAMES = [
  "content-enter",
  "nav-sheet-enter",
  "nav-sheet-exit",
  "scroll-edge-enter",
  "state-delay-pulse",
  "state-enter",
] as const;

const RETIRED_KEYFRAMES = ["overlay-enter", "overlay-exit", "toast-material"] as const;

const PROPERTIES = [
  "--hover",
  "--press",
  "--sel",
  "--mat",
  "--l-x",
  "--l-y",
  "--l-z",
  "--l-i",
  "--l-hx",
  "--l-hy",
  "--puck-x",
  "--puck-w",
] as const;

const REGISTERED = new Map<string, string>();

for (const match of motion.matchAll(/@property\s+(--[\w-]+)\s*\{([^}]*)\}/g)) {
  const block = match[2] ?? "";
  const initial = /initial-value:\s*([^;]+);/.exec(block)?.[1]?.trim() ?? "";
  REGISTERED.set(match[1] ?? "", initial);
}

const consumers = `${material}\n${utilities}`;

function roleValue(name: string): string {
  const match = new RegExp(`${name}:\\s*([^;]+);`).exec(motion);
  return (match?.[1] ?? "").replaceAll(/\s+/g, " ").trim();
}

const STATE = roleValue("--motion-state");
const STATE_ACTIVE = roleValue("--motion-state-active");
const LIGHT_FLOW = roleValue("--motion-light-flow");
const OVERLAY_ENTER = roleValue("--motion-overlay-enter");
const OVERLAY_EXIT = roleValue("--motion-overlay-exit");

function transitionProperties(declaration: string): string[] {
  const resolved = declaration
    .replaceAll("var(--motion-overlay-enter)", OVERLAY_ENTER)
    .replaceAll("var(--motion-overlay-exit)", OVERLAY_EXIT)
    .replaceAll("var(--motion-state-active)", STATE_ACTIVE)
    .replaceAll("var(--motion-state)", STATE)
    .replaceAll("var(--motion-light-flow)", LIGHT_FLOW);
  return resolved.split(",").map((part) => part.trim().split(/\s+/)[0] ?? "");
}

function ruleBodies(source: string, matches: (selector: string) => boolean): string[] {
  return [...source.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter((match) => matches((match[1] ?? "").replaceAll(/\s+/g, " ").trim()))
    .map((match) => (match[2] ?? "").replaceAll(/\s+/g, " ").trim());
}

function selectorAt(source: string, index: number): string {
  const open = source.lastIndexOf("{", index);
  if (open === -1) return "";
  const previous = Math.max(source.lastIndexOf("}", open), source.lastIndexOf(";", open));
  return source
    .slice(previous + 1, open)
    .replaceAll(/\s+/g, " ")
    .trim();
}

const TRANSITION_SITES = [
  { name: "material.css", text: material },
  { name: "utilities.css", text: utilities },
  { name: "a11y.css", text: a11y },
].flatMap((sheet) =>
  [...sheet.text.matchAll(/transition:\s*([^;]+);/g)].map((match) => ({
    name: sheet.name,
    selector: selectorAt(sheet.text, match.index ?? 0),
    declaration: match[1] ?? "",
  })),
);

const reduced = a11y.slice(a11y.indexOf("(prefers-reduced-motion: reduce)"));

function reducedValue(name: string): string {
  const match = new RegExp(`${name}:\\s*([^;]+);`).exec(reduced);
  return (match?.[1] ?? "").replaceAll(/\s+/g, " ").trim();
}

const MS_DURATION = /^\s*(\d+(?:\.\d+)?)ms\s*$/;

function durationMs(name: string): number {
  const match = new RegExp(`${name}:\\s*([^;]+);`).exec(scale);
  const raw = match?.[1];
  const parsed = raw === undefined ? null : MS_DURATION.exec(raw);
  if (parsed === null) throw new Error(`motion-contract: ${name} is not a millisecond duration`);
  const value = Number(parsed[1]);
  if (!Number.isFinite(value)) throw new Error(`motion-contract: ${name} is not numeric`);
  return value;
}

const REDUCED_STATE = reducedValue("--motion-state");

describe("motion tokens", () => {
  test("registers every animated scalar with the recipe fallback as its initial", () => {
    expect([...REGISTERED.keys()].sort()).toEqual([...PROPERTIES].sort());

    for (const [name, initial] of REGISTERED) {
      expect(initial).not.toBe("");
      for (const usage of consumers.matchAll(new RegExp(`var\\(${name},\\s*([^)]+)\\)`, "g"))) {
        expect(usage[1]?.trim()).toBe(initial);
      }
    }

    expect(motion).toContain("inherits: false");
  });

  test("loads before the material recipe", () => {
    expect(index.indexOf("tokens.motion.css")).toBeLessThan(index.indexOf("material.css"));
  });

  test("ships one spring per speed, each starting at 0 and settling at 1", () => {
    const curves = [...motion.matchAll(/linear\(([^)]*)\)/g)].map((match) =>
      (match[1] ?? "").split(",").map((step) => Number(step.trim())),
    );

    expect(curves.length).toBeGreaterThanOrEqual(3);
    for (const curve of curves) {
      expect(curve[0]).toBe(0);
      expect(curve.at(-1)).toBe(1);
      expect(Math.max(...curve)).toBeLessThanOrEqual(1.13);
    }
  });
});

describe("transition discipline", () => {
  test("animates only registered scalars, color, opacity or transform", () => {
    for (const site of TRANSITION_SITES) {
      const mobile = site.selector.includes(".mobile-");
      for (const property of transitionProperties(site.declaration)) {
        expect(
          REGISTERED.has(property) ||
            ["color", "opacity", "transform", "none"].includes(property) ||
            (mobile && ["scale", "rotate"].includes(property)),
        ).toBe(true);
      }
    }
  });

  test("keeps scale and rotate transitions off desktop selectors", () => {
    for (const site of TRANSITION_SITES) {
      if (site.selector.includes(".mobile-")) continue;
      const properties = transitionProperties(site.declaration);
      expect({ selector: site.selector, scale: properties.includes("scale") }).toEqual({
        selector: site.selector,
        scale: false,
      });
      expect({ selector: site.selector, rotate: properties.includes("rotate") }).toEqual({
        selector: site.selector,
        rotate: false,
      });
    }
  });

  test("never transitions everything", () => {
    expect(`${motion}${material}${utilities}${a11y}`).not.toMatch(/transition:\s*all\b/);
  });

  test("keeps focus on glass and press geometry inside the coarse media", () => {
    const focusStart = utilities.indexOf(":focus-visible,\n");
    expect(focusStart).toBeGreaterThan(-1);
    const focus = utilities.slice(focusStart, utilities.indexOf("}", focusStart));
    expect(focus).not.toMatch(/(?<![\w-])scale\s*:/);
    expect(focus).not.toContain("transform:");
    expect(focus).not.toContain("transition:");

    const activeStart = utilities.indexOf(":focus-visible:active,\n");
    expect(activeStart).toBeGreaterThan(-1);
    const active = utilities.slice(activeStart, utilities.indexOf("}", activeStart));
    expect(active).toContain("--press: 1");
    expect(active).not.toMatch(/(?<![\w-])scale\s*:/);

    const baseStart = utilities.indexOf(".press,\n");
    expect(baseStart).toBeGreaterThan(-1);
    const base = utilities.slice(baseStart, utilities.indexOf("}", baseStart));
    expect(base).not.toMatch(/(?<![\w-])scale\s*:/);
    expect(utilities).toContain(
      "@media (hover: none) and (pointer: coarse) and (prefers-reduced-motion: no-preference) {",
    );
  });

  test("keeps light flow on controls and small overlays only", () => {
    expect(utilities).toContain(
      '[data-role="control"] {\n    transition: var(--motion-state), var(--motion-light-flow);',
    );
    expect(utilities).toContain("[data-dragging]");
    expect(material).not.toContain("--motion-light-flow");
  });
});

describe("material and state recipes", () => {
  test("always tints from the hover, selection and press scalars", () => {
    expect(material).toContain(
      "calc(var(--hover, 0) * 7% + var(--sel, 0) * 14% - var(--press, 0) * 4%)",
    );
    for (const recipe of ["--l-control-light", "--l-panel-light", "--l-overlay-light"]) {
      expect(material).toMatch(new RegExp(`${recipe}:\\s*var\\(--l-tint\\)`));
    }
    expect(material).toContain("--l-touch");
  });

  test("lets state selectors own the scalars, not the paint", () => {
    expect(material).not.toContain("--state-hover-tint)");
    expect(material).toMatch(
      /--surface-key-strength:\s*calc\(var\(--surface-key-raw\) \* \(1 \+ 0\.12/,
    );
  });

  test("materializes overlays through the shared overlay roles, not keyframes", () => {
    const overlay = (suffix: string) =>
      ruleBodies(
        utilities,
        (selector) =>
          selector.includes('[data-slot="dialog-content"]') && selector.endsWith(suffix),
      );

    const enter = overlay(")").filter((body) => body.includes("var(--motion-overlay-enter)"));
    expect(enter).toHaveLength(1);
    expect(enter[0]).toContain("transition: var(--motion-overlay-enter);");
    expect(enter[0]).not.toContain("--spring-fluid");
    expect(enter[0]).not.toContain("animation");

    expect(utilities).toContain(
      "transition: var(--motion-overlay-enter), var(--motion-light-flow);",
    );

    const exit = overlay("[data-ending-style]").filter((body) => body.includes("--mat"));
    expect(exit).toHaveLength(1);
    expect(exit[0]).toContain("transition: var(--motion-overlay-exit);");
    expect(exit[0]).not.toContain("animation");

    const starting = overlay("[data-starting-style]");
    expect(starting).toHaveLength(1);
    expect(starting[0]).toContain("--mat: 0");
    expect(starting[0]).toContain("transform: scale(0.96)");
    expect(utilities).toContain("[data-open]");
    expect(utilities).toContain("transform-origin: var(--transform-origin");
  });

  test("keeps state and overlay roles on the damped spring, never overshooting", () => {
    for (const role of [
      "--motion-state",
      "--motion-state-active",
      "--motion-overlay-enter",
      "--motion-overlay-exit",
    ]) {
      expect(roleValue(role)).not.toMatch(/--spring-(fluid|liquid)/);
    }

    expect(roleValue("--motion-overlay-enter")).toContain("var(--spring-damped)");
    expect(roleValue("--motion-overlay-exit")).toContain("var(--ease-out)");
    expect(roleValue("--motion-state-active")).toContain("--press var(--dur-fast) var(--ease-out)");
    expect(roleValue("--motion-state")).toContain("--sel var(--dur-slow) var(--spring-damped)");
  });

  test("reserves the overshooting springs for the finger-carried recipes", () => {
    const carriers = [...utilities.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter((match) => /--spring-(fluid|liquid)/.test(match[2] ?? ""))
      .map((match) => (match[1] ?? "").replaceAll(/\s+/g, " ").trim());

    expect(carriers).toEqual([".segmented-indicator", ".nav-active-pill"]);
    expect(material).not.toMatch(/--spring-(fluid|liquid)/);
  });

  test("ships a monotonic state spring and keeps overshoot on the gesture curves", () => {
    const curve = (name: string): number[] => {
      const match = new RegExp(`${name}:\\s*linear\\(([^)]*)\\)`).exec(motion);
      return (match?.[1] ?? "").split(",").map((step) => Number(step.trim()));
    };

    expect(Math.max(...curve("--spring-damped"))).toBeLessThanOrEqual(1);
    expect(Math.max(...curve("--spring-fluid"))).toBeGreaterThan(1);
    expect(Math.max(...curve("--spring-liquid"))).toBeGreaterThan(1);
  });

  test("keeps exactly the surviving keyframes and retires the overlay, toast and mobile sheet ones", () => {
    const declared = [...sheets.matchAll(/@keyframes\s+([\w-]+)/g)]
      .map((match) => match[1] ?? "")
      .sort();

    expect(declared).toEqual([...KEYFRAMES].sort());
    for (const retired of [
      ...RETIRED_KEYFRAMES,
      "mobile-scrim-enter",
      "mobile-scrim-exit",
      "mobile-sheet-enter",
      "mobile-sheet-exit",
      "mobile-sheet-fade-in",
      "mobile-sheet-fade-out",
    ]) {
      expect(sheets).not.toMatch(new RegExp(`@keyframes\\s+${retired}\\b`));
    }
  });
});

describe("reduced motion", () => {
  test("redefines every spring, collapses every beat to zero and removes travel", () => {
    for (const spring of ["--spring-snap", "--spring-fluid", "--spring-liquid"]) {
      expect(reduced).toContain(`${spring}:`);
    }
    expect(reduced).toContain("--motion-light-flow: none");
    expect(reduced).not.toContain("--press-scale");
    expect(reduced).not.toContain("--focus-scale");
    expect(reduced).toContain(".segmented-indicator");

    const instant = durationMs("--dur-instant");
    expect(instant).toBe(0);
    expect(instant).toBeLessThan(Math.min(durationMs("--dur-fade"), durationMs("--dur-fast")));
    expect(STATE).not.toContain("--dur-instant");
    expect(REDUCED_STATE).not.toMatch(/\d/);
    for (const role of ["--hover", "--press", "--sel", "color"]) {
      expect(REDUCED_STATE).toContain(`${role} var(--dur-instant) ease-out`);
    }
  });

  test("deletes the blanket important block", () => {
    expect(a11y).not.toMatch(/\*::before/);
    expect(a11y).not.toMatch(/animation-iteration-count:\s*1 !important/);
  });
});

describe("state surface motion", () => {
  function keyframeProperties(name: string): string[] {
    const body =
      new RegExp(`@keyframes\\s+${name}\\s*\\{([\\s\\S]*?)\\n\\}`).exec(utilities)?.[1] ?? "";
    return [...body.matchAll(/^\s*([a-z-]+)\s*:/gm)].map((match) => match[1] ?? "");
  }

  test("skeleton holds then pulses with opacity-only keyframes", () => {
    expect(skeleton).toContain('aria-hidden="true"');
    expect(skeleton).toContain("content-fade state-delay");
    expect(utilities).toMatch(/\.state-delay\s*\{[^}]*animation:\s*state-delay-pulse[^}]*infinite/);
    const properties = keyframeProperties("state-delay-pulse");
    expect(properties).toContain("opacity");
    expect(properties.every((property) => property === "opacity" || property === "transform")).toBe(
      true,
    );
  });

  test("region enters once with opacity-only keyframes", () => {
    expect(region).toContain('"state-enter"');
    expect(utilities).toMatch(/\.state-enter\s*\{[^}]*animation:\s*state-enter var\(--dur-base\)/);
    const properties = keyframeProperties("state-enter");
    expect(properties).toContain("opacity");
    expect(properties.every((property) => property === "opacity" || property === "transform")).toBe(
      true,
    );
  });
});

interface RouteMotionCall {
  readonly keyframes: Keyframe[];
  readonly options: KeyframeAnimationOptions;
}

function installRouteMotionDom(reduced: boolean): {
  readonly reads: () => number;
  readonly restore: () => void;
} {
  const keys = ["document", "window", "getComputedStyle"] as const;
  const previous = keys.map(
    (key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const,
  );
  const values: Record<string, string> = {
    "--dur-fast": "120ms",
    "--dur-slow": "320ms",
    "--spring-damped": "linear(0, 1)",
  };
  let reads = 0;
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    writable: true,
    value: { documentElement: {} },
  });
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    writable: true,
    value: { matchMedia: () => ({ matches: reduced }) },
  });
  Object.defineProperty(globalThis, "getComputedStyle", {
    configurable: true,
    writable: true,
    value: () => {
      reads += 1;
      return { getPropertyValue: (name: string) => values[name] ?? "" };
    },
  });
  return {
    reads: () => reads,
    restore: () => {
      for (const [key, descriptor] of previous) {
        if (descriptor === undefined) Reflect.deleteProperty(globalThis, key);
        else Object.defineProperty(globalThis, key, descriptor);
      }
    },
  };
}

function motionNode(calls: RouteMotionCall[]): Element {
  const animation = {
    playState: "finished",
    cancel: () => {},
    finished: Promise.resolve(),
  } as unknown as Animation;
  return {
    animate: (keyframes: Keyframe[], options: KeyframeAnimationOptions) => {
      calls.push({ keyframes, options });
      return animation;
    },
  } as unknown as Element;
}

describe("route motion tokens", () => {
  test("resolves the beat once and never calls getComputedStyle per navigation", () => {
    resetRouteMotionTokenCache();
    const calls: RouteMotionCall[] = [];
    const dom = installRouteMotionDom(false);
    try {
      const node = motionNode(calls);
      animateRoute(node, "push");
      animateRoute(node, "pop");
      expect(calls).toHaveLength(2);
      expect(calls[0]?.options).toEqual({ duration: 320, easing: "linear(0, 1)" });
      expect(dom.reads()).toBe(1);
    } finally {
      dom.restore();
      resetRouteMotionTokenCache();
    }
  });

  test("keeps the fade-only beat under reduced motion", () => {
    resetRouteMotionTokenCache();
    const calls: RouteMotionCall[] = [];
    const dom = installRouteMotionDom(true);
    try {
      animateRoute(motionNode(calls), "push");
      expect(calls).toHaveLength(1);
      expect(calls[0]?.keyframes).toEqual([{ opacity: "0" }, { opacity: 1 }]);
      expect(calls[0]?.options).toEqual({ duration: 120, easing: "cubic-bezier(0.2, 0, 0, 1)" });
    } finally {
      dom.restore();
      resetRouteMotionTokenCache();
    }
  });
});
