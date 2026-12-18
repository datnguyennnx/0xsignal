import { DUR_FAST_FALLBACK_MS } from "@/lib/timing";

const MATRIX = /^matrix(3d)?\(([^)]+)\)$/;
const TRANSLATE_Y = /translateY\(\s*(-?[\d.]+)px\s*\)/;
const TRANSLATE_3D = /translate3d\(\s*[^,]+,\s*(-?[\d.]+)px/;

const SPRING = "var(--spring-damped)";
const EASE = "var(--ease-out)";
const SETTLE_MIN_MS = 180;
const SETTLE_MAX_MS = 420;
const REDUCED_FADE_MS = DUR_FAST_FALLBACK_MS;

/** One spring drives both directions: retargeting mid-flight reverses from the value on screen. */
export const PRESENCE_SPRING = {
  response: 0.13,
  reducedResponse: 0.12,
  restDistance: 0.02,
  restVelocity: 0.25,
  maxStep: 1 / 30,
  substep: 1 / 240,
} as const;

export interface SpringState {
  value: number;
  velocity: number;
}

export function stepPresenceSpring(
  motion: SpringState,
  target: number,
  travel: boolean,
  elapsed: number,
): void {
  const omega =
    (2 * Math.PI) / (travel ? PRESENCE_SPRING.response : PRESENCE_SPRING.reducedResponse);
  const stiffness = omega * omega;
  const damping = 2 * omega;
  let remaining = elapsed;
  while (remaining > 0) {
    const delta = Math.min(remaining, PRESENCE_SPRING.substep);
    remaining -= delta;
    motion.velocity += (-stiffness * (motion.value - target) - damping * motion.velocity) * delta;
    const next = motion.value + motion.velocity * delta;
    if (next <= 0 || next >= 1) {
      motion.value = next <= 0 ? 0 : 1;
      motion.velocity = 0;
    } else {
      motion.value = next;
    }
  }
}

export interface OverlayMotionOptions {
  readonly reduced: boolean;
}

export interface OverlayMotion {
  readonly exiting: boolean;
  /** The value on screen right now, including an exit already in flight. */
  current(): number;
  /** Take the property from a moving surface without moving it. */
  grab(offset: number): void;
  /** Follow the finger: the same property, transition off. */
  move(offset: number): void;
  /** Hand the property back to a spring that lands on `offset`. */
  settleTo(offset: number, velocity: number): void;
  /** Leave from wherever the surface is now. */
  exit(velocity?: number): void;
  /** Keep the written value, hand the timing back to the stylesheet. */
  finish(): void;
  /** Drop everything this controller wrote. */
  reset(): void;
}

function readOffset(transform: string): number {
  const matrix = MATRIX.exec(transform);
  if (matrix !== null) {
    const parts = matrix[2].split(",").map(Number);
    const offset = matrix[1] === undefined ? parts[5] : parts[13];
    return offset !== undefined && Number.isFinite(offset) ? offset : 0;
  }
  const matchY = TRANSLATE_Y.exec(transform);
  if (matchY !== null) return Number(matchY[1]);
  const translate3d = TRANSLATE_3D.exec(transform);
  return translate3d === null ? 0 : Number(translate3d[1]);
}

function presentationOffset(node: HTMLElement): number {
  if (typeof window === "undefined") return readOffset(node.style.transform);
  const computed = readOffset(window.getComputedStyle(node).transform);
  return computed === 0 ? readOffset(node.style.transform) : computed;
}

/* A spring still travelling keeps its speed, so it needs less time for the same reach. */
function settleDuration(travel: number, velocity: number): number {
  const carried = Math.min(Math.abs(velocity) * 60, 120);
  const raw = SETTLE_MIN_MS + Math.abs(travel) * 0.35 - carried;
  return Math.round(Math.min(SETTLE_MAX_MS, Math.max(SETTLE_MIN_MS, raw)));
}

function transition(node: HTMLElement, property: string, duration: number, timing: string): void {
  node.style.transitionProperty = property;
  node.style.transitionDuration = `${duration}ms`;
  node.style.transitionTimingFunction = timing;
}

function clearTransition(node: HTMLElement): void {
  node.style.transitionProperty = "";
  node.style.transitionDuration = "";
  node.style.transitionTimingFunction = "";
}

/* While the finger owns the property there is no transition to race it. */
function hold(node: HTMLElement): void {
  node.style.transitionProperty = "none";
  node.style.transitionDuration = "0ms";
  node.style.transitionTimingFunction = "";
}

function offsetTransform(offset: number): string {
  return `translateY(${offset.toFixed(2)}px)`;
}

function exitDistance(node: HTMLElement, from: number): number {
  const height = node.getBoundingClientRect().height;
  const travel = height > 0 ? height : typeof window === "undefined" ? 0 : window.innerHeight;
  return Math.max(travel, from + 1);
}

export function createOverlayMotion(
  node: HTMLElement,
  { reduced }: OverlayMotionOptions,
): OverlayMotion {
  let exiting = false;

  return {
    get exiting() {
      return exiting;
    },

    current: () => presentationOffset(node),

    grab: (offset) => {
      exiting = false;
      hold(node);
      node.style.animation = "none";
      node.style.opacity = "1";
      node.style.transform = offsetTransform(offset);
    },

    move: (offset) => {
      exiting = false;
      hold(node);
      if (node.style.opacity !== "") node.style.opacity = "";
      node.style.transform = offsetTransform(offset);
    },

    settleTo: (offset, velocity) => {
      exiting = false;
      if (reduced) {
        node.style.transitionProperty = "none";
        node.style.transitionDuration = "0ms";
        node.style.transitionTimingFunction = "";
        node.style.transform = "";
        return;
      }
      const travel = offset - presentationOffset(node);
      transition(node, "transform", settleDuration(travel, velocity), SPRING);
      node.style.transform = offsetTransform(offset);
    },

    exit: (velocity = 0) => {
      if (exiting) return;
      exiting = true;
      if (reduced) {
        transition(node, "opacity", REDUCED_FADE_MS, EASE);
        node.style.opacity = "0";
        return;
      }
      const from = presentationOffset(node);
      const distance = exitDistance(node, from);
      transition(node, "transform", settleDuration(distance - from, velocity), SPRING);
      node.style.transform = offsetTransform(distance);
    },

    finish: () => {
      exiting = false;
      clearTransition(node);
    },

    reset: () => {
      exiting = false;
      clearTransition(node);
      node.style.transform = "";
      node.style.opacity = "";
      node.style.animation = "";
    },
  };
}
