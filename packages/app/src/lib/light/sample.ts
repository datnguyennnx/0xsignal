export interface Vec2 {
  x: number;
  y: number;
}

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Sun {
  x: number;
  y: number;
  z: number;
  falloff: number;
}

export interface LightSample {
  x: number;
  y: number;
  z: number;
  i: number;
  hx: number;
  hy: number;
}

const QUANTUM = 0.01;

const ZERO = 1e-6;

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

export function sampleLight(sun: Sun, rect: Rect, height: number): LightSample {
  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;
  const dx = sun.x - centerX;
  const dy = sun.y - centerY;
  const dz = sun.z - height;
  const length = Math.hypot(dx, dy, dz);
  const falloff = length / sun.falloff;

  if (length < ZERO) {
    return { x: 0, y: 0, z: 1, i: 1, hx: 0.5, hy: 0.5 };
  }

  return {
    x: dx / length,
    y: dy / length,
    z: dz / length,
    i: 1 / (1 + falloff * falloff),
    hx: rect.width === 0 ? 0.5 : clamp01((sun.x - rect.left) / rect.width),
    hy: rect.height === 0 ? 0.5 : clamp01((sun.y - rect.top) / rect.height),
  };
}

function quantize(value: number): number {
  const snapped = Math.round(value / QUANTUM) * QUANTUM;
  return snapped === 0 ? 0 : snapped;
}

export function quantizeSample(sample: LightSample): LightSample {
  return {
    x: quantize(sample.x),
    y: quantize(sample.y),
    z: quantize(sample.z),
    i: quantize(sample.i),
    hx: quantize(sample.hx),
    hy: quantize(sample.hy),
  };
}
