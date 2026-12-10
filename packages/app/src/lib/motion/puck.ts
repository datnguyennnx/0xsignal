export interface PuckBox {
  x: number;
  width: number;
}

export function puckBox(
  activeLeft: number,
  activeWidth: number,
  trackLeft: number,
  trackWidth: number,
): PuckBox {
  const width = Math.max(0, Math.min(activeWidth, trackWidth));
  const x = Math.max(0, Math.min(activeLeft - trackLeft, trackWidth - width));
  return { x: Math.round(x), width: Math.round(width) };
}
