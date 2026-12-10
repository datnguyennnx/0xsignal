import type { CSSProperties } from "react";

const PAINT_UTILITIES = [
  "bg-",
  "backdrop-",
  "border-",
  "shadow-",
  "opacity-",
  "filter-",
  "saturate-",
  "ring-",
  "fill-",
  "stroke-",
] as const;

const RAW_ALPHA =
  /(?:^|:)(?:bg|border|text|fill|stroke|ring|shadow|divide|outline|from|via|to)-[^/\s:]+[/]\d+/;
const RAW_COLOR = /oklch\(|rgb\(|hsl\(|#/;

const PAINT_STYLE: readonly (keyof CSSProperties)[] = [
  "background",
  "backgroundColor",
  "backgroundImage",
  "backgroundBlendMode",
  "border",
  "borderColor",
  "borderTopColor",
  "borderRightColor",
  "borderBottomColor",
  "borderLeftColor",
  "boxShadow",
  "color",
  "fill",
  "filter",
  "backdropFilter",
  "WebkitBackdropFilter",
  "mixBlendMode",
  "opacity",
  "outline",
  "outlineColor",
  "stroke",
  "textDecorationColor",
  "textShadow",
];

function utilityName(token: string): string {
  let depth = 0;
  let start = 0;
  for (let index = 0; index < token.length; index += 1) {
    const character = token[index];
    if (character === "\\") {
      index += 1;
    } else if (character === "[" || character === "(") {
      depth += 1;
    } else if (character === "]" || character === ")") {
      depth = Math.max(depth - 1, 0);
    } else if (character === ":" && depth === 0) {
      start = index + 1;
    }
  }

  const segment = token.slice(start);
  const end = segment.search(/[[(/]/);
  const name = end === -1 ? segment : segment.slice(0, end);
  return name.replace(/^!+/, "");
}

function findPaintToken(className: string): string | undefined {
  for (const token of className.split(/\s+/)) {
    if (token === "") continue;
    const utility = utilityName(token);
    if (PAINT_UTILITIES.some((paint) => utility.startsWith(paint))) return token;
    if (RAW_ALPHA.test(token) || RAW_COLOR.test(token)) return token;
  }
  return undefined;
}

function findPaintStyle(style: CSSProperties | undefined): string | undefined {
  if (style === undefined) return undefined;
  for (const property of PAINT_STYLE) {
    if (style[property] !== undefined) return property;
  }
  return undefined;
}

export function assertSurfacePaint(
  className: string | undefined,
  style: CSSProperties | undefined,
): void {
  const token = className === undefined ? undefined : findPaintToken(className);
  if (token !== undefined) {
    throw new Error(
      `Surface className is layout-only; found "${token}" in "${className}". Paint resolves from role.`,
    );
  }

  const property = findPaintStyle(style);
  if (property !== undefined) {
    throw new Error(`Surface style is layout-only; found inline paint "${property}".`);
  }
}
