export interface DragSample {
  readonly at: number;
  readonly y: number;
}

export interface VelocityWindow {
  readonly windowMs?: number;
  readonly minSpanMs?: number;
}

const VELOCITY_WINDOW_MS = 100;
const VELOCITY_MIN_SPAN_MS = 8;

/*
 * Each millisecond of a free flick keeps 99.8% of its speed, so the distance it
 * still has to travel sums to v / (1 - decay). The handoff picks the detent the
 * finger was actually heading for, not the one it happened to stop over.
 */
const MOMENTUM_DECAY = 0.998;

/** Pixels per millisecond over the newest window; 0 when the samples are too tight. */
export function dragVelocity(
  samples: readonly DragSample[],
  { windowMs = VELOCITY_WINDOW_MS, minSpanMs = VELOCITY_MIN_SPAN_MS }: VelocityWindow = {},
): number {
  const last = samples.at(-1);
  if (last === undefined) return 0;
  const first = samples.find((sample) => sample.at >= last.at - windowMs) ?? last;
  const elapsed = last.at - first.at;
  if (elapsed < minSpanMs) return 0;
  return (last.y - first.y) / elapsed;
}

/** Where the flick comes to rest, in the same unit as `offset`. */
export function projectMomentum(
  offset: number,
  velocityPxPerMs: number,
  decay: number = MOMENTUM_DECAY,
): number {
  if (velocityPxPerMs === 0 || decay <= 0 || decay >= 1) return offset;
  const velocityPxPerSecond = velocityPxPerMs * 1000;
  return offset + (velocityPxPerSecond / 1000) * (decay / (1 - decay));
}

export function nearestDetent(projected: number, detents: readonly number[]): number {
  let nearest = detents[0] ?? projected;
  for (const detent of detents) {
    if (Math.abs(detent - projected) < Math.abs(nearest - projected)) nearest = detent;
  }
  return nearest;
}
