/**
 * The one reduced-motion answer, for every role and every mobile screen.
 *
 * `styles/a11y.css` renders `reducedMotionCss()` and
 * `styles/__tests__/a11y-motion.test.ts` compares the two, so a role cannot be
 * instant in the stylesheet and eased in code.
 *
 * Roles
 *   state     press, hover, select: instant tint, no scale
 *   overlay   menus, popovers, dialogs, sheets: 120ms cross-fade, no transform
 *   drag      direct 1:1 under the finger, undamped instant release
 *   light     parallax and the light flow: off
 *   theme     colour scheme change: instant
 *   skeleton  placeholder: static
 *
 * Colour and opacity stay because they carry the meaning; travel, overshoot and
 * looping go. This is a gentler equivalent, not silence.
 */

export type MotionRole = "state" | "overlay" | "drag" | "light" | "theme" | "skeleton";

export interface MotionAnswer {
  /** Time to reach the target; `0` is a hard cut. */
  readonly ms: number;
  /** The change fades instead of travelling, so it is still legible. */
  readonly crossFade: boolean;
  /** Transform, scale, translate, parallax: the vestibular part of a move. */
  readonly travel: boolean;
  /** Passing the target before settling. Momentum only, so never here. */
  readonly overshoot: boolean;
}

export type MotionMap = Readonly<Record<MotionRole, MotionAnswer>>;

function still(ms: number): MotionAnswer {
  return { ms, crossFade: false, travel: false, overshoot: false };
}

const CROSS_FADE_MS = 120;

export const REDUCED_MOTION: MotionMap = {
  state: still(0),
  overlay: { ms: CROSS_FADE_MS, crossFade: true, travel: false, overshoot: false },
  drag: still(0),
  light: still(0),
  theme: still(0),
  skeleton: still(0),
};

/**
 * The reduced map when the person asked for less motion, `null` when the
 * authored motion stands and `styles/tokens.motion.css` owns the numbers.
 */
export function motionFor(prefersReducedMotion: boolean): MotionMap | null {
  return prefersReducedMotion ? REDUCED_MOTION : null;
}

const INSTANT = [
  "--hover var(--dur-instant) ease-out",
  "--press var(--dur-instant) ease-out",
  "--sel var(--dur-instant) ease-out",
  "color var(--dur-instant) ease-out",
].join(", ");

/**
 * The declarations of the reduced `:root` block, in order. Every spring
 * collapses to one non-oscillating curve; the overlay beat becomes the same
 * 120ms in both directions; state is an instant tint.
 */
const REDUCED_MOTION_TOKENS: readonly (readonly [name: string, value: string])[] = [
  ["--spring-damped", "ease-out"],
  ["--spring-snap", "ease-out"],
  ["--spring-fluid", "ease-out"],
  ["--spring-liquid", "ease-out"],
  ["--motion-enter", "var(--dur-fast)"],
  ["--motion-exit", "var(--dur-fast)"],
  ["--motion-overlay-enter", "--mat var(--dur-fast) linear"],
  ["--motion-overlay-exit", "--mat var(--dur-fast) linear"],
  ["--motion-state", INSTANT],
  ["--motion-state-active", INSTANT],
  ["--motion-light-flow", "none"],
];

/** The `:root` block `styles/a11y.css` carries under `prefers-reduced-motion`. */
export function reducedMotionCss(): string {
  const body = REDUCED_MOTION_TOKENS.map(([name, value]) => `  ${name}: ${value};`).join("\n");
  return `:root {\n${body}\n}`;
}
