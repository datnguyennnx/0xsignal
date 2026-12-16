import { readFileSync } from "node:fs";

export type Mode = "light" | "dark";
export type Oklch = { l: number; c: number; h: number; alpha: number };
export type Rgb = [number, number, number];
export type Point = [number, number];
export type Lookup = (name: string) => string | undefined;

const clip = (value: number, low: number, high: number): number =>
  Math.min(high, Math.max(low, value));

const MATERIAL_ALPHA_DEFAULT = 0.32;

const source = (name: string): string =>
  readFileSync(new URL(`../${name}`, import.meta.url), "utf8");

const optionalSource = (name: string): string => {
  try {
    return source(name);
  } catch {
    return "";
  }
};

export const CSS = {
  primitive: source("tokens.primitive.css"),
  data: source("tokens.data.css"),
  semantic: source("tokens.semantic.css"),
  material: source("tokens.material.css"),
  paint: source("material.css"),
  utilities: source("utilities.css"),
  scale: source("tokens.scale.css"),
  a11y: source("a11y.css"),
  preferences: source("preferences.css"),
  entry: optionalSource("../index.css"),
} as const;

export function declarations(block: string): Map<string, string> {
  const found = new Map<string, string>();
  for (const match of block.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    const name = match[1];
    const value = match[2];
    if (name !== undefined && value !== undefined) {
      found.set(name, value.replaceAll(/\s+/g, " ").trim());
    }
  }
  return found;
}

export function blocks() {
  const semantic = CSS.semantic;
  const material = CSS.material;
  const semanticLightAt = semantic.indexOf(":root,\n.light {");
  const semanticDarkAt = semantic.indexOf(':is([data-theme="dark"], .dark)');
  const materialLightAt = material.indexOf(":root,\n  .light {");
  const materialDarkAt = material.indexOf(':is([data-theme="dark"], .dark)');
  const mobileLightAt = material.indexOf('\n  [data-shell="mobile"] {');
  const mobileDarkAt = material.indexOf(
    '\n  :is([data-theme="dark"], .dark) [data-shell="mobile"] {',
  );
  const markers = [
    semanticLightAt,
    semanticDarkAt,
    materialLightAt,
    materialDarkAt,
    mobileLightAt,
    mobileDarkAt,
  ];
  if (markers.some((at) => at < 0)) throw new Error("style block markers moved");
  const swapAt = Math.max(CSS.preferences.indexOf('html[data-market-colors="swapped"]'), 0);
  return {
    semanticShared: declarations(semantic.slice(0, semanticLightAt)),
    light: declarations(semantic.slice(semanticLightAt, semanticDarkAt)),
    dark: declarations(semantic.slice(semanticDarkAt)),
    materialShared: declarations(material.slice(0, materialLightAt)),
    materialLight: declarations(material.slice(materialLightAt, materialDarkAt)),
    materialDark: declarations(material.slice(materialDarkAt, mobileLightAt)),
    mobileLight: declarations(material.slice(mobileLightAt, mobileDarkAt)),
    mobileDark: declarations(material.slice(mobileDarkAt)),
    preferenceDefaults: declarations(CSS.preferences.slice(0, swapAt)),
  };
}

export function lookups(): Record<Mode, Lookup> {
  const map = blocks();
  const primitive = declarations(CSS.primitive);
  const dataLightAt = CSS.data.indexOf(":root,\n.light {");
  const dataDarkAt = CSS.data.indexOf(':is([data-theme="dark"], .dark)');
  if (dataLightAt < 0 || dataDarkAt < 0) throw new Error("data block markers moved");
  const dataLight = declarations(CSS.data.slice(dataLightAt, dataDarkAt));
  const dataDark = declarations(CSS.data.slice(dataDarkAt));
  const chain = (
    material: Map<string, string>,
    mobile: Map<string, string>,
    mode: Map<string, string>,
    data: Map<string, string>,
  ): Lookup => {
    const order = [
      data,
      mode,
      material,
      mobile,
      map.materialShared,
      map.semanticShared,
      map.preferenceDefaults,
      primitive,
    ];
    return (name) => order.map((entry) => entry.get(name)).find((value) => value !== undefined);
  };
  return {
    light: chain(map.materialLight, map.mobileLight, map.light, dataLight),
    dark: chain(map.materialDark, map.mobileDark, map.dark, dataDark),
  };
}

function splitTop(value: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];
    if (char === "(") depth += 1;
    else if (char === ")") depth -= 1;
    else if (char === "," && depth === 0) {
      parts.push(value.slice(start, index).trim());
      start = index + 1;
    }
  }
  parts.push(value.slice(start).trim());
  return parts.filter((part) => part.length > 0);
}

function closingParen(raw: string, from: number): number {
  let depth = 0;
  let index = from;
  do {
    const char = raw[index];
    if (char === "(") depth += 1;
    else if (char === ")") depth -= 1;
    index += 1;
  } while (index < raw.length && depth > 0);
  return index;
}

function arithmetic(raw: string): string[] {
  const tokens: string[] = [];
  let index = 0;
  while (index < raw.length) {
    const char = raw[index] ?? "";
    if (/\s/.test(char)) {
      index += 1;
    } else if ("+-*/".includes(char)) {
      tokens.push(char);
      index += 1;
    } else {
      const start = index;
      while (index < raw.length && !/[\s()+\-*/]/.test(raw[index] ?? "")) index += 1;
      let end = index;
      if (raw[index] === "(") {
        end = closingParen(raw, index);
        index = end;
      } else if (end === start) {
        index += 1;
      }
      tokens.push(raw.slice(start, end));
    }
  }
  return tokens;
}

function expression(raw: string, find: Lookup): number {
  const tokens = arithmetic(raw);
  let at = 0;
  const factor = (): number => {
    const token = tokens[at] ?? "0";
    at += 1;
    if (token === "-") return -factor();
    if (token === "+") return factor();
    if (token.startsWith("(") && token.endsWith(")")) return expression(token.slice(1, -1), find);
    return number(token, find);
  };
  const product = (): number => {
    let total = factor();
    while (tokens[at] === "*" || tokens[at] === "/") {
      const operator = tokens[at];
      at += 1;
      const operand = factor();
      total = operator === "*" ? total * operand : total / operand;
    }
    return total;
  };
  let total = product();
  while (tokens[at] === "+" || tokens[at] === "-") {
    const operator = tokens[at];
    at += 1;
    const operand = product();
    total = operator === "+" ? total + operand : total - operand;
  }
  return total;
}

function number(raw: string, find: Lookup): number {
  const value = raw.trim();
  if (value.endsWith("%")) return Number(value.slice(0, -1)) / 100;
  const variable = /^var\((--[a-z0-9-]+)(?:,\s*(.+))?\)$/i.exec(value);
  if (variable !== null) {
    const name = variable[1] ?? "";
    const applied = name === "--material-alpha" ? String(MATERIAL_ALPHA_DEFAULT) : undefined;
    const next = find(name) ?? variable[2] ?? applied;
    if (next === undefined) throw new Error(`unresolved value: ${name}`);
    return number(next, find);
  }
  const calc = /^calc\((.+)\)$/i.exec(value);
  if (calc !== null) return expression(calc[1] ?? "0", find);
  const parsed = Number(value);
  if (Number.isNaN(parsed)) throw new Error(`not a number: ${value}`);
  return parsed;
}

const decode = (value: number): number =>
  value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
const encode = (value: number): number =>
  value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055;

export function fromEncoded(encoded: Rgb): Oklch {
  const [r, g, b] = encoded.map((value) => decode(clip(value, 0, 1)));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const lightness = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const axisB = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return {
    l: lightness,
    c: Math.hypot(a, axisB),
    h: ((Math.atan2(axisB, a) * 180) / Math.PI + 360) % 360,
    alpha: 1,
  };
}

function splitWeight(part: string): { color: string; weight?: string } {
  let depth = 0;
  let spaceAt = -1;
  for (let index = 0; index < part.length; index += 1) {
    const char = part[index];
    if (char === "(") depth += 1;
    else if (char === ")") depth -= 1;
    else if (char === " " && depth === 0) spaceAt = index;
  }
  if (spaceAt === -1) return { color: part };
  const tail = part.slice(spaceAt + 1);
  if (/^[\d.]+%$/.test(tail) || /^calc\(.+\)$/.test(tail) || /^var\(--[a-z0-9-]+\)$/i.test(tail)) {
    return { color: part.slice(0, spaceAt), weight: tail };
  }
  return { color: part };
}

function mixParts(value: string): { space: string; parts: string[] } | null {
  const head = /^color-mix\(\s*in\s+(srgb|oklab|oklch)\s*,\s*/i.exec(value);
  if (head === null) return null;
  let depth = 0;
  let close = -1;
  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];
    if (char === "(") depth += 1;
    else if (char === ")") {
      depth -= 1;
      if (depth === 0) {
        close = index;
        break;
      }
    }
  }
  if (close !== value.length - 1) return null;
  return {
    space: (head[1] ?? "srgb").toLowerCase(),
    parts: splitTop(value.slice(head[0].length, close)),
  };
}

export function parseColor(raw: string, find: Lookup, seen = new Set<string>()): Oklch {
  const value = raw.replaceAll(/\s+/g, " ").trim();
  const variable = /^var\((--[a-z0-9-]+)(?:,\s*(.+))?\)$/i.exec(value);
  if (variable !== null) {
    const name = variable[1] ?? "";
    if (seen.has(name)) throw new Error(`cycle: ${name}`);
    const next = find(name);
    if (next === undefined && variable[2] === undefined) {
      throw new Error(`unresolved token: ${name}`);
    }
    return parseColor(next ?? variable[2] ?? "", find, new Set([...seen, name]));
  }
  if (value === "transparent") return { l: 0, c: 0, h: 0, alpha: 0 };
  if (value === "white") return { l: 1, c: 0, h: 0, alpha: 1 };
  if (value === "black") return { l: 0, c: 0, h: 0, alpha: 1 };

  const triplet = /^(\d{1,3}) (\d{1,3}) (\d{1,3})(?: ?\/ ?(.+))?$/.exec(value);
  if (triplet !== null) {
    const base = fromEncoded([
      Number(triplet[1]) / 255,
      Number(triplet[2]) / 255,
      Number(triplet[3]) / 255,
    ]);
    return { ...base, alpha: triplet[4] === undefined ? 1 : number(triplet[4], find) };
  }

  const hex = /^#([0-9a-f]{3,8})$/i.exec(value);
  if (hex !== null) {
    const digits = hex[1] ?? "";
    const wide = digits.length >= 6;
    const channel = (index: number): number => {
      const at = wide ? index * 2 : index;
      const pair = wide ? digits.slice(at, at + 2) : (digits[at] ?? "0").repeat(2);
      return Number.parseInt(pair, 16) / 255;
    };
    return {
      ...fromEncoded([channel(0), channel(1), channel(2)]),
      alpha: digits.length === 8 ? Number.parseInt(digits.slice(6, 8), 16) / 255 : 1,
    };
  }

  const oklch = /^oklch\(([\d.]+) ([\d.]+) ([\d.]+)(?: ?\/ ?(.+))?\)$/i.exec(value);
  if (oklch !== null) {
    return {
      l: Number(oklch[1]),
      c: Number(oklch[2]),
      h: Number(oklch[3]),
      alpha: oklch[4] === undefined ? 1 : number(oklch[4], find),
    };
  }

  const rgb = /^rgba?\((.+)\)$/i.exec(value);
  if (rgb !== null) {
    const [body = "", alpha] = (rgb[1] ?? "").split(" / ");
    const base = parseColor(body, find, new Set(seen));
    return { ...base, alpha: alpha === undefined ? base.alpha : number(alpha, find) };
  }

  const mix = mixParts(value);
  if (mix !== null) {
    const { space } = mix;
    const [first, second] = mix.parts.map((part) => {
      const split = splitWeight(part);
      return {
        color: parseColor(split.color, find, new Set(seen)),
        weight: split.weight === undefined ? Number.NaN : number(split.weight, find),
      };
    });
    if (first === undefined) throw new Error(`empty mix: ${value}`);
    const other = second ?? { color: { ...first.color, alpha: 0 }, weight: Number.NaN };
    const firstWeight = Number.isNaN(first.weight)
      ? Number.isNaN(other.weight)
        ? 0.5
        : 1 - other.weight
      : first.weight;
    const secondWeight = Number.isNaN(other.weight) ? 1 - firstWeight : other.weight;
    const total = firstWeight + secondWeight;
    const weight = total === 0 ? 0.5 : firstWeight / total;
    if (first.color.alpha === 0 || other.color.alpha === 0) {
      const keeps = first.color.alpha === 0 ? other : first;
      const share = first.color.alpha === 0 ? 1 - weight : weight;
      return { ...keeps.color, alpha: keeps.color.alpha * share };
    }
    const alpha = first.color.alpha * weight + other.color.alpha * (1 - weight);
    if (space === "srgb") {
      const a = encoded(first.color);
      const b = encoded(other.color);
      const head = first.color.alpha * weight;
      const tail = other.color.alpha * (1 - weight);
      const mixed = [0, 1, 2].map((index) =>
        clip(((a[index] ?? 0) * head + (b[index] ?? 0) * tail) / alpha, 0, 1),
      ) as Rgb;
      return { ...fromEncoded(mixed), alpha };
    }
    if (space === "oklab") {
      const a = abOf(first.color);
      const b = abOf(other.color);
      const axisA = a[0] * weight + b[0] * (1 - weight);
      const axisB = a[1] * weight + b[1] * (1 - weight);
      const l = first.color.l * weight + other.color.l * (1 - weight);
      return {
        l,
        c: Math.hypot(axisA, axisB),
        h: ((Math.atan2(axisB, axisA) * 180) / Math.PI + 360) % 360,
        alpha,
      };
    }
    return {
      l: first.color.l * weight + other.color.l * (1 - weight),
      c: first.color.c * weight + other.color.c * (1 - weight),
      h: first.color.h * weight + other.color.h * (1 - weight),
      alpha,
    };
  }

  throw new Error(`unsupported color: ${value}`);
}

export function tokenColor(lookup: Lookup, name: string): Oklch {
  const raw = lookup(name);
  if (raw === undefined) throw new Error(`missing token: ${name}`);
  return parseColor(raw, lookup);
}

export const abOf = (color: Oklch): Point => {
  const radians = (color.h * Math.PI) / 180;
  return [color.c * Math.cos(radians), color.c * Math.sin(radians)];
};

export const deltaAb = (first: Point, second: Point): number =>
  Math.hypot(first[0] - second[0], first[1] - second[1]);

export function toLinear(color: Oklch): Rgb {
  const [a, b] = abOf(color);
  const l = (color.l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (color.l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (color.l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    clip(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, 0, 1),
    clip(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, 0, 1),
    clip(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s, 0, 1),
  ];
}

export const encoded = (color: Oklch): Rgb => toLinear(color).map(encode) as Rgb;

export function overEncoded(front: Rgb, alpha: number, backdrop: Rgb): Rgb {
  return [0, 1, 2].map((index) =>
    clip(alpha * (front[index] ?? 0) + (1 - alpha) * (backdrop[index] ?? 0), 0, 1),
  ) as Rgb;
}

export function composite(color: Oklch, backdrop: Rgb): Rgb {
  return overEncoded(encoded(color), color.alpha, backdrop);
}

export function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((value) => decode(clip(value, 0, 1)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(first: Rgb, second: Rgb): number {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

export function ratio(color: Oklch, backdrop: Rgb): number {
  return contrastRatio(composite(color, backdrop), backdrop);
}

export function hexOf(color: Oklch): string {
  return `#${encoded(color)
    .map((value) =>
      Math.round(value * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

export function gradientStops(raw: string, find: Lookup): Oklch[] {
  const body = /gradient\((.+)\)$/i.exec(raw.trim())?.[1] ?? "";
  if (body === "") return [];
  const entries = splitTop(body);
  if (/^[+-]?[\d.]+deg$/.test(entries[0] ?? "")) entries.shift();
  return entries.map((entry) =>
    parseColor(entry.replace(/\s+[\d.]+%(\s+[\d.]+%)*$/, "").trim(), find),
  );
}

export function stopsSpan(stops: Oklch[]): number {
  let span = 0;
  for (let first = 0; first < stops.length; first += 1) {
    for (let second = first + 1; second < stops.length; second += 1) {
      const a = abOf(stops[first] as Oklch);
      const b = abOf(stops[second] as Oklch);
      span = Math.max(span, deltaAb(a, b));
    }
  }
  return span;
}
