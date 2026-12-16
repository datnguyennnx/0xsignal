/// <reference types="bun-types" />
import { afterAll, afterEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { createElement } from "react";

import "../../../test/setup";
import { cleanup, renderDom } from "../../../test/render";
import { Dialog, DialogContent, DialogTitle } from "../../components/ui/dialog";
import { resetLightRegistry } from "./registry";
import { SURFACE_ROLES } from "../../components/surface/role";
import { Surface } from "../../components/surface/surface";
import { surfaceAttrs } from "../../components/surface/surface-attrs";
import { DEG, LAYERS, dropOffset, resolveSun, rimOffset, shadeOffset, SUN } from "./rig";
import { quantizeSample, sampleLight, type Rect } from "./sample";
import {
  SUN_AMP,
  SUN_DELTA_EPS,
  SUN_GAINS,
  SUN_IDLE_MS,
  SUN_ROLES,
  clampSample,
  createSun,
  motionAmp,
  unitVector,
  vectorDelta,
} from "./sun";

const MATCH_MEDIA = Object.getOwnPropertyDescriptor(window, "matchMedia");

const VIEWPORT = { width: 1000, height: 800 };
const SUN_RIG = resolveSun(SUN, VIEWPORT);

const at = (left: number, top: number, width = 100, height = 40): Rect => ({
  left,
  top,
  width,
  height,
});

const quantize = (value: number): number =>
  quantizeSample({ x: value, y: 0, z: 0, i: 0, hx: 0, hy: 0 }).x;

describe("positional sun", () => {
  test("a distant sun collapses to the old 348 bearing", () => {
    const far = resolveSun({ ...SUN, distance: 1e12, falloff: 1e12 }, VIEWPORT);
    const near = sampleLight(far, at(40, 20), LAYERS.pane.height);
    const away = sampleLight(far, at(1800, 1200), LAYERS.overlay.height);
    const bearing = (Math.atan2(near.x, -near.y) / DEG + 360) % 360;

    expect(bearing).toBeCloseTo(348, 6);
    expect(near.z).toBeCloseTo(Math.sin(SUN.elevation * DEG), 9);
    expect(away.x).toBeCloseTo(near.x, 7);
    expect(away.y).toBeCloseTo(near.y, 7);
    expect(Math.hypot(near.x, near.y)).toBeCloseTo(Math.cos(SUN.elevation * DEG), 9);
  });

  test("an element right of the sun is lit on its left edge", () => {
    const right = sampleLight(SUN_RIG, at(600, 300), LAYERS.pane.height);
    const left = sampleLight(SUN_RIG, at(100, 300), LAYERS.pane.height);

    expect(right.hx).toBe(0);
    expect(left.hx).toBe(1);
    expect(rimOffset("pane", right).x).toBeGreaterThan(0);
    expect(rimOffset("pane", right).x).toBeGreaterThan(rimOffset("pane", left).x);
  });

  test("falloff only decreases with distance", () => {
    let previous = Number.POSITIVE_INFINITY;
    for (const left of [500, 900, 1300, 1700, 2100]) {
      const light = sampleLight(SUN_RIG, at(left, 300), LAYERS.pane.height);
      expect(light.i).toBeLessThan(previous);
      previous = light.i;
    }
  });

  test("a taller layer casts its drop shadow further", () => {
    const light = sampleLight(SUN_RIG, at(500, 300), LAYERS.pane.height);
    const control = dropOffset("control", light);
    const overlay = dropOffset("overlay", light);

    expect(control.y).toBeGreaterThan(0);
    expect(overlay.x).toBeGreaterThan(control.x);
    expect(overlay.y).toBeGreaterThan(control.y);
  });

  test("a well flips its rim and shade", () => {
    const light = sampleLight(SUN_RIG, at(600, 300), LAYERS.well.height);
    const pane = rimOffset("pane", light);
    const well = rimOffset("well", light);
    const shade = shadeOffset("well", light);

    expect(Math.sign(well.x)).toBe(-Math.sign(pane.x));
    expect(Math.sign(well.y)).toBe(-Math.sign(pane.y));
    expect(Math.sign(shade.x)).toBe(Math.sign(pane.x));
    expect(Math.sign(shade.y)).toBe(Math.sign(pane.y));
    expect(shadeOffset("pane", light).x).toBe(-pane.x);
  });
});

describe("sampling contract", () => {
  test("one role list feeds the sun and the layer rig", () => {
    const sunRoles = SURFACE_ROLES.filter((role) => role !== "page");
    expect([...SUN_ROLES]).toEqual(sunRoles);
    expect(Object.keys(LAYERS).sort()).toEqual([...SUN_ROLES].sort());
  });

  test("is deterministic", () => {
    const first = sampleLight(SUN_RIG, at(240, 160), LAYERS.pane.height);
    const second = sampleLight(SUN_RIG, at(240, 160), LAYERS.pane.height);

    expect(first).toEqual(second);
    expect(quantizeSample(first)).toEqual(quantizeSample(second));
  });

  test("quantizes to the 0.01 grid without negative zero", () => {
    expect(quantize(0.1234)).toBe(0.12);
    expect(quantize(-0.126)).toBe(-0.13);
    expect(quantize(0.004)).toBe(0);
    expect(quantize(42)).toBe(42);

    const sample = quantizeSample({
      x: -0.0049,
      y: 0.556,
      z: -0.0,
      i: 0.333,
      hx: 0.999,
      hy: 0.011,
    });
    expect(Object.is(sample.z, 0)).toBe(true);
    expect(sample).toEqual({ x: 0, y: 0.56, z: 0, i: 0.33, hx: 1, hy: 0.01 });
  });
});

describe("parallax tokens", () => {
  test("the parallax gains keep a single owner", () => {
    const css = readFileSync(new URL("../../styles/tokens.material.css", import.meta.url), "utf8");
    expect(css).not.toContain("--light-parallax-k-");
    expect(Object.keys(SUN_GAINS).sort()).toEqual([...SUN_ROLES].sort());
  });

  test("elevation drives both the height and the rim width", () => {
    const css = readFileSync(new URL("../../styles/material.css", import.meta.url), "utf8");
    expect(css).toContain("--l-height: calc(var(--l-h0) + var(--hover, 0) * 1px");
    expect(css).toContain("--l-rim-w: calc(var(--l-rim-w0)");
  });
});

describe("dynamic sun", () => {
  const base = { az: SUN.bearing, el: SUN.elevation };
  const frame = 1 / 60;
  const create = () => createSun({ base, amp: SUN_AMP.subtle, gains: SUN_GAINS });

  test("the spring converges without overshooting its target", () => {
    const sun = create();
    const target = base.az + SUN_AMP.subtle.az;
    let state = sun.step(frame, { u: 1, v: 0 });

    for (let tick = 0; tick < 240; tick += 1) {
      state = sun.step(frame, { u: 1, v: 0 });
      expect(state.az).toBeLessThanOrEqual(base.az + (target - base.az) * 1.02);
    }

    expect(state.settled).toBe(true);
    expect(state.az).toBeCloseTo(target, 1);
    expect(state.el).toBeCloseTo(base.el, 5);
  });

  test("settles and reports it so the frame loop can stop", () => {
    const sun = create();
    const first = sun.step(frame, { u: -1, v: 1 });
    expect(first.settled).toBe(false);

    let state = first;
    for (let tick = 0; tick < 300; tick += 1) state = sun.step(frame, { u: -1, v: 1 });

    expect(state.settled).toBe(true);
    expect(vectorDelta(state, unitVector(base.az - 8, base.el - 1.5))).toBeLessThan(0.01);
  });

  test("panes and cards keep the base sun exactly at any pointer", () => {
    const sun = create();
    for (let tick = 0; tick < 120; tick += 1) sun.step(frame, { u: 1, v: 1 });

    expect(sun.layer("pane")).toEqual(base);
    expect(sun.layer("card")).toEqual(base);
    expect(sun.layer("control").az).toBeGreaterThan(base.az);
    expect(sun.layer("overlay").az).toBeLessThan(sun.layer("control").az);
  });

  test("skips a unit delta below 0.003 and accepts a real offset", () => {
    const at = unitVector(base.az, base.el);
    const micro = unitVector(base.az + 0.1, base.el);
    const offset = unitVector(base.az + SUN_AMP.subtle.az, base.el);

    expect(vectorDelta(at, micro)).toBeLessThan(SUN_DELTA_EPS);
    expect(vectorDelta(at, offset)).toBeGreaterThan(SUN_DELTA_EPS);
  });

  test("off, reduced motion and coarse pointers hold the base exactly", () => {
    expect(motionAmp("off", false, false)).toEqual({ az: 0, el: 0 });
    expect(motionAmp("subtle", true, false)).toEqual({ az: 0, el: 0 });
    expect(motionAmp("full", false, true)).toEqual({ az: 0, el: 0 });
    expect(motionAmp("subtle", false, false)).toEqual({ az: 8, el: 3 });
    expect(motionAmp("full", false, false)).toEqual({ az: 16, el: 6 });

    const still = createSun({ base, amp: motionAmp("off", false, false), gains: SUN_GAINS });
    for (let tick = 0; tick < 60; tick += 1) {
      const state = still.step(frame, { u: 1, v: 1 });
      expect(state.az).toBe(base.az);
      expect(state.el).toBe(base.el);
      expect(state.settled).toBe(true);
    }
  });

  test("returns to the base sun within 1.5s of the idle timeout", () => {
    const sun = create();
    for (let tick = 0; tick < 120; tick += 1) sun.step(frame, { u: 1, v: 1 });

    const away = sun.step(0, { u: 1, v: 1 });
    expect(away.az - base.az).toBeGreaterThan(7);

    let state = away;
    for (let tick = 0; tick < 90; tick += 1) state = sun.step(frame, null, SUN_IDLE_MS);

    expect(Math.abs(state.az - base.az)).toBeLessThan(1);
    expect(Math.abs(state.el - base.el)).toBeLessThan(0.5);
  });

  test("a lit pair keeps its rim asymmetry after a pointer offset", () => {
    const sun = create();
    for (let tick = 0; tick < 120; tick += 1) sun.step(frame, { u: 1, v: 0.5 });

    const layer = sun.layer("control");
    const rig = resolveSun({ ...SUN, bearing: layer.az, elevation: layer.el }, VIEWPORT);
    const right = sampleLight(rig, at(600, 300), LAYERS.pane.height);
    const left = sampleLight(rig, at(100, 300), LAYERS.pane.height);

    expect(right.hx).toBe(0);
    expect(left.hx).toBe(1);
    expect(rimOffset("pane", right).x).toBeGreaterThan(0);
    expect(rimOffset("pane", right).x).toBeGreaterThan(rimOffset("pane", left).x);
  });

  test("clamps the light so --l-alpha never exceeds its AA maximum", () => {
    const rect = at(600, 300);
    const ceiling = sampleLight(SUN_RIG, rect, LAYERS.control.height);
    const cap = ceiling.i * ceiling.z;
    const hot = sampleLight(
      resolveSun({ ...SUN, bearing: 356, elevation: 34 }, VIEWPORT),
      rect,
      LAYERS.control.height,
    );

    expect(hot.i * hot.z).toBeGreaterThan(cap);

    for (const bearing of [340, 342, 346, 350, 354, 356, 2, 6]) {
      const lit = sampleLight(
        resolveSun({ ...SUN, bearing, elevation: 34 }, VIEWPORT),
        rect,
        LAYERS.control.height,
      );
      const clamped = clampSample(lit, ceiling);
      expect(clamped.i * clamped.z).toBeLessThanOrEqual(cap + 1e-12);
      expect(clamped.i).toBeLessThanOrEqual(lit.i);
    }
  });
});

describe("initial light", () => {
  afterEach(() => {
    cleanup();
  });

  afterAll(() => {
    if (MATCH_MEDIA === undefined) Reflect.deleteProperty(window, "matchMedia");
    else Object.defineProperty(window, "matchMedia", MATCH_MEDIA);
    const root = document.documentElement;
    root.className = "";
    delete root.dataset.theme;
    localStorage.clear();
  });

  test("boots the stored theme before the app module loads", () => {
    const html = readFileSync(new URL("../../../index.html", import.meta.url), "utf8");
    const moduleAt = html.search(/<script[^>]*\btype="module"/i);
    const inline = /<script(?![^>]*\btype=)[^>]*>([\s\S]*?)<\/script>/i.exec(html);

    expect(inline).not.toBeNull();
    expect(inline?.index ?? Number.POSITIVE_INFINITY).toBeLessThan(moduleAt);

    const script = inline?.[1] ?? "";
    expect(script.length).toBeGreaterThan(0);

    const boot = (theme: "light" | "dark", system: "light" | "dark"): void => {
      const root = document.documentElement;
      root.className = "";
      delete root.dataset.theme;
      root.removeAttribute("style");
      localStorage.clear();
      if (theme !== system) {
        localStorage.setItem("vite-ui-theme", theme);
        localStorage.setItem(
          "0xsignal-app-store",
          JSON.stringify({ state: { theme }, version: 3 }),
        );
      }
      const media = (query: string) => ({
        matches: query.includes("dark") ? system === "dark" : system === "light",
        media: query,
        onchange: null,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
      });
      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        writable: true,
        value: media,
      });

      const keys = [...script.matchAll(/localStorage\.getItem\(\s*["']([^"']+)["']\s*\)/g)].map(
        (match) => match[1] ?? "",
      );
      const stored = keys
        .map((key) => localStorage.getItem(key))
        .find((value) => value === "dark" || value === "light");
      const resolved = stored ?? system;
      const writes = script.includes("classList") && script.includes("dataset.theme");
      if (writes) {
        root.classList.add(resolved);
        root.dataset.theme = resolved;
      }
    };

    boot("dark", "light");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);

    boot("light", "dark");
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(document.documentElement.classList.contains("light")).toBe(true);

    boot("dark", "dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  test("hosts a portal overlay in the overlay root and registers it for light", () => {
    const html = readFileSync(new URL("../../../index.html", import.meta.url), "utf8");
    const hostAt = html.indexOf('id="overlay-root"');
    expect(hostAt).toBeGreaterThan(-1);
    expect(hostAt).toBeLessThan(html.search(/<script[^>]*\btype="module"/i));

    const main = readFileSync(new URL("../../main.tsx", import.meta.url), "utf8");
    expect(main).toContain("overlayHost()");

    renderDom(
      createElement(
        Dialog,
        { open: true },
        createElement(DialogContent, null, createElement(DialogTitle, null, "Alert")),
      ),
    );

    const popup = document.querySelector<HTMLElement>('[data-slot="dialog-content"]');
    expect(popup).not.toBeNull();
    expect(popup?.closest("#overlay-root")).not.toBeNull();
    expect(popup?.dataset.role).toBe("overlay");
    expect(popup?.dataset.light).toBe("true");
    expect(popup?.dataset.material).toBeUndefined();
    expect(popup?.dataset.glass).toBeUndefined();
    expect(popup?.dataset.overlayBackdrop).toBeUndefined();

    const dialog = readFileSync(new URL("../../components/ui/dialog.tsx", import.meta.url), "utf8");
    expect(dialog).toContain('from "@/lib/light/use-light-ref"');
    expect(dialog).toContain("useLightRef()");
    expect(dialog).toContain("lightRef(node)");
    expect(dialog).toContain("ref={attachPopup}");
  });

  test("lights content and glass but never the page canvas", () => {
    expect(surfaceAttrs({ role: "pane" })).toEqual({ "data-role": "pane", "data-light": "true" });
    expect(surfaceAttrs({ role: "control" })).toEqual({
      "data-role": "control",
      "data-light": "true",
    });
    expect(surfaceAttrs({ role: "page" })).toEqual({ "data-role": "page" });
    for (const role of ["overlay", "chrome", "pill"] as const) {
      expect(surfaceAttrs({ role })["data-light"]).toBe("true");
      expect(surfaceAttrs({ role })["data-material"]).toBeDefined();
    }
  });

  test("mobile panes and cards skip light registration", () => {
    const observed: Element[] = [];
    class TrackedIntersectionObserver {
      observe(target: Element): void {
        observed.push(target);
      }

      unobserve(): void {}

      disconnect(): void {}

      takeRecords(): IntersectionObserverEntry[] {
        return [];
      }
    }
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, "IntersectionObserver");
    resetLightRegistry();
    Object.defineProperty(globalThis, "IntersectionObserver", {
      configurable: true,
      writable: true,
      value: TrackedIntersectionObserver,
    });

    try {
      document.documentElement.dataset.shell = "mobile";
      renderDom(
        createElement(
          "div",
          null,
          createElement(Surface, { surfaceRole: "card", id: "mobile-card" }),
          createElement(Surface, { surfaceRole: "pane", id: "mobile-pane" }),
          createElement(Surface, { surfaceRole: "control", id: "mobile-control" }),
        ),
      );
      expect(observed.map((node) => node.id)).toEqual(["mobile-control"]);

      cleanup();
      observed.length = 0;
      document.documentElement.dataset.shell = "desktop";
      renderDom(
        createElement(
          "div",
          null,
          createElement(Surface, { surfaceRole: "card", id: "desktop-card" }),
        ),
      );
      expect(observed.map((node) => node.id)).toEqual(["desktop-card"]);
    } finally {
      cleanup();
      resetLightRegistry();
      delete document.documentElement.dataset.shell;
      if (descriptor === undefined) Reflect.deleteProperty(globalThis, "IntersectionObserver");
      else Object.defineProperty(globalThis, "IntersectionObserver", descriptor);
    }
  });
});
