/**
 * One route-motion vocabulary for the app.
 *
 * A push enters from the trailing edge and a pop from the leading edge; both
 * travel the same distance over the same beat, so forward and back read as one
 * gesture mirrored. WAAPI is the sole owner of a route's transform and opacity:
 * no other transition may animate a route or the container that holds it.
 *
 * The curve is damped. A screen that merely appeared carries no momentum, so it
 * never overshoots. A navigation that interrupts a running beat starts from the
 * value on screen, so a reversal continues instead of snapping back to rest.
 */

export type RouteMotionKind = "push" | "pop";

const TRAVEL = "1.5rem";
const FALLBACK_EASING = "cubic-bezier(0.2, 0, 0, 1)";
const FALLBACK_TRAVEL_MS = 320;
const FALLBACK_FADE_MS = 120;
const REST: Keyframe = { opacity: 1, transform: "none" };

const inFlight = new WeakMap<Element, Animation>();

/** A replace carries no direction, so it takes no travel: the content simply swaps. */
export function routeMotionKind(navigationType: string): RouteMotionKind | null {
  if (navigationType === "PUSH") return "push";
  if (navigationType === "POP") return "pop";
  return null;
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function token(node: Element, name: string): string {
  return getComputedStyle(node).getPropertyValue(name).trim();
}

function durationMs(node: Element, name: string, fallback: number): number {
  const raw = token(node, name);
  const milliseconds = raw.endsWith("ms")
    ? Number(raw.slice(0, -2))
    : Number(raw.slice(0, -1)) * 1000;
  if (!Number.isFinite(milliseconds) || milliseconds <= 0) return fallback;
  return Math.round(milliseconds);
}

/** The value the node shows right now, so an interruption continues from it. */
function onScreen(node: Element): Keyframe | null {
  const style = getComputedStyle(node);
  const transform = style.transform;
  const opacity = style.opacity;
  if (transform === "" && opacity === "") return null;
  return {
    transform: transform === "" ? "none" : transform,
    opacity: opacity === "" ? "1" : opacity,
  };
}

function enter(kind: RouteMotionKind): Keyframe {
  const offset = kind === "pop" ? `-${TRAVEL}` : TRAVEL;
  return { opacity: 0.4, transform: `translateX(${offset})` };
}

function start(node: Element, keyframes: Keyframe[], reduced: boolean): Animation | null {
  const duration = reduced
    ? durationMs(node, "--dur-fast", FALLBACK_FADE_MS)
    : durationMs(node, "--dur-slow", FALLBACK_TRAVEL_MS);
  const spring = reduced ? "" : token(node, "--spring-damped");
  const easing = spring === "" ? FALLBACK_EASING : spring;

  try {
    return node.animate(keyframes, { duration, easing });
  } catch {
    try {
      return node.animate(keyframes, { duration, easing: FALLBACK_EASING });
    } catch {
      return null;
    }
  }
}

/**
 * Play the push or pop beat on `node`. Reduced motion keeps the fade and drops
 * the travel, so the change still registers without anything sliding.
 */
export function animateRoute(node: Element | null, kind: RouteMotionKind | null): void {
  if (node === null || kind === null || typeof node.animate !== "function") return;

  const previous = inFlight.get(node);
  const interrupted = previous !== undefined && previous.playState === "running";
  const from = interrupted ? onScreen(node) : null;
  previous?.cancel();

  const reduced = prefersReducedMotion();
  const keyframes: Keyframe[] = reduced
    ? [{ opacity: from?.opacity ?? "0" }, { opacity: 1 }]
    : [from ?? enter(kind), REST];

  const animation = start(node, keyframes, reduced);
  if (animation === null) return;

  inFlight.set(node, animation);
  void animation.finished
    .catch(() => {})
    .finally(() => {
      if (inFlight.get(node) === animation) inFlight.delete(node);
    });
}
