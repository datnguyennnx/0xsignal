import type { LightSample, Sun, Vec2 } from "./sample";
import { DEG, SUN, type SunRole, type SunTokens } from "./sun";

export { DEG, SUN };
export type { SunTokens };

export interface Viewport {
  width: number;
  height: number;
}

export interface LightLayer {
  height: number;
  relief: number;
  rim: number;
  shade: number;
  sheen: number;
}

const PANE: LightLayer = { height: 6, relief: 1, rim: 1, shade: 1, sheen: 0.62 };

export const LAYERS = {
  control: { height: 2, relief: 1, rim: 0.75, shade: 1, sheen: 0.7 },
  well: { height: 0, relief: -1, rim: 1.4, shade: 2, sheen: 0.45 },
  pane: PANE,
  card: PANE,
  overlay: { height: 12, relief: 1, rim: 1, shade: 1, sheen: 0.58 },
} as const satisfies Record<SunRole, LightLayer>;

export type LayerName = keyof typeof LAYERS;

export function resolveSun(tokens: SunTokens, viewport: Viewport): Sun {
  const bearing = tokens.bearing * DEG;
  const elevation = tokens.elevation * DEG;
  const horizontal = tokens.distance * Math.cos(elevation);

  return {
    x: viewport.width / 2 + horizontal * Math.sin(bearing),
    y: viewport.height / 2 - horizontal * Math.cos(bearing),
    z: tokens.distance * Math.sin(elevation),
    falloff: tokens.falloff,
  };
}

export function rimOffset(layer: LayerName, light: LightSample): Vec2 {
  const { relief, rim } = LAYERS[layer];
  return { x: -relief * rim * light.x, y: -relief * rim * light.y };
}

export function shadeOffset(layer: LayerName, light: LightSample): Vec2 {
  const { relief, shade } = LAYERS[layer];
  return { x: relief * shade * light.x, y: relief * shade * light.y };
}

export function dropOffset(layer: LayerName, light: LightSample): Vec2 {
  const { height } = LAYERS[layer];
  return { x: (-light.x / light.z) * height, y: (-light.y / light.z) * height };
}
