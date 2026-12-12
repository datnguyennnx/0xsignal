import { SUN_ROLES, type SunRole } from "@/components/surface/role";
import type { LightSample } from "./sample";

export { SUN_ROLES, type SunRole };

export const DEG = Math.PI / 180;

export type LightMotion = "off" | "subtle" | "full";

export interface SunTokens {
  bearing: number;
  elevation: number;
  distance: number;
  falloff: number;
}

export const SUN: SunTokens = {
  bearing: 348,
  elevation: 34,
  distance: 900,
  falloff: 1800,
};

export interface SunAmp {
  az: number;
  el: number;
}

export interface SunVector {
  x: number;
  y: number;
  z: number;
}

export interface SunState extends SunVector {
  az: number;
  el: number;
  settled: boolean;
}

export interface PointerOffset {
  u: number;
  v: number;
}

export interface SunOptions {
  base: SunAmp;
  amp: SunAmp;
  gains: Record<SunRole, number>;
}

export interface SunHandle {
  step: (dt: number, pointer: PointerOffset | null, idleMs?: number) => SunState;
  layer: (role: SunRole) => SunAmp;
}

export const SUN_AMP: Record<LightMotion, SunAmp> = {
  off: { az: 0, el: 0 },
  subtle: { az: 8, el: 3 },
  full: { az: 16, el: 6 },
};

export const SUN_GAINS: Record<SunRole, number> = {
  control: 0.8,
  overlay: 0.6,
  well: 0.8,
  pane: 0,
  card: 0,
};

export const SUN_IDLE_MS = 2000;
export const SUN_DELTA_EPS = 0.003;

const OMEGA = { active: 8, idle: 3 } as const;
const SETTLE = { error: 0.002, velocity: 0.01 } as const;
const MAX_DT = 0.064;

const clampUnit = (value: number): number => Math.min(1, Math.max(-1, value));

export function motionAmp(
  mode: LightMotion,
  reducedMotion: boolean,
  coarsePointer: boolean,
): SunAmp {
  if (mode === "off" || reducedMotion || coarsePointer) return { az: 0, el: 0 };
  return SUN_AMP[mode];
}

export function unitVector(az: number, el: number): SunVector {
  const a = az * DEG;
  const e = el * DEG;
  const cosEl = Math.cos(e);
  return { x: Math.sin(a) * cosEl, y: -Math.cos(a) * cosEl, z: Math.sin(e) };
}

export function vectorDelta(a: SunVector, b: SunVector): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

export function clampSample(sample: LightSample, ceiling: LightSample): LightSample {
  const cap = ceiling.i * ceiling.z;
  if (sample.z <= 0 || sample.i * sample.z <= cap) return sample;
  return { ...sample, i: cap / sample.z };
}

function velocityVector(az: number, el: number, azRate: number, elRate: number): SunVector {
  const a = az * DEG;
  const e = el * DEG;
  const cosEl = Math.cos(e);
  const azRad = azRate * DEG;
  const elRad = elRate * DEG;
  return {
    x: Math.cos(a) * cosEl * azRad - Math.sin(a) * Math.sin(e) * elRad,
    y: Math.sin(a) * cosEl * azRad + Math.cos(a) * Math.sin(e) * elRad,
    z: Math.cos(e) * elRad,
  };
}

function spring(
  position: number,
  velocity: number,
  target: number,
  omega: number,
  dt: number,
): [number, number] {
  const offset = position - target;
  const drift = velocity + omega * offset;
  const decay = Math.exp(-omega * dt);
  return [target + (offset + drift * dt) * decay, (velocity - omega * drift * dt) * decay];
}

export function createSun({ base, amp, gains }: SunOptions): SunHandle {
  let az = base.az;
  let el = base.el;
  let azRate = 0;
  let elRate = 0;
  let target: SunAmp = { az: base.az, el: base.el };

  return {
    step(dt, pointer, idleMs = 0) {
      const elapsed = Math.min(Math.max(dt, 0), MAX_DT);
      const idle = pointer === null && idleMs >= SUN_IDLE_MS;

      if (pointer !== null) {
        target = {
          az: base.az + amp.az * clampUnit(pointer.u),
          el: base.el - amp.el * clampUnit(pointer.v) * 0.5,
        };
      } else if (idle) {
        target = { az: base.az, el: base.el };
      }

      const omega = idle ? OMEGA.idle : OMEGA.active;
      if (elapsed > 0) {
        [az, azRate] = spring(az, azRate, target.az, omega, elapsed);
        [el, elRate] = spring(el, elRate, target.el, omega, elapsed);
      }

      const rate = velocityVector(az, el, azRate, elRate);
      const settled =
        vectorDelta(unitVector(az, el), unitVector(target.az, target.el)) < SETTLE.error &&
        Math.hypot(rate.x, rate.y, rate.z) < SETTLE.velocity;

      return { ...unitVector(az, el), az, el, settled };
    },
    layer(role) {
      const gain = gains[role];
      return { az: base.az + (az - base.az) * gain, el: base.el + (el - base.el) * gain };
    },
  };
}
