/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { animateRoute, resetRouteMotionTokenCache } from "../../lib/motion/route-motion";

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
