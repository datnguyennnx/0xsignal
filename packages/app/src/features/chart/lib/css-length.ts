const FALLBACK_ROOT_FONT_SIZE = 16;
const MAX_VAR_DEPTH = 8;

export interface TokenReader {
  fontSize?: string;
  getPropertyValue(name: string): string;
}

export interface ViewportSize {
  widthPx: number;
  heightPx: number;
}

export interface LengthContext {
  style: TokenReader;
  rootFontSizePx: number;
  viewportWidthPx: number;
  viewportHeightPx: number;
  percentBasisPx?: number;
  charWidthPx?: number;
  exHeightPx?: number;
  containerWidthPx?: number;
  containerHeightPx?: number;
}

/** An unresolved length names the unit that could not be resolved; `null` means malformed input. */
export type LengthResolution =
  | { readonly status: "resolved"; readonly px: number }
  | { readonly status: "unresolved"; readonly unit: string | null };

interface LengthCursor {
  text: string;
  index: number;
}

interface LengthState {
  unit: string | null;
}

const isDigit = (char: string | undefined): boolean =>
  char !== undefined && char >= "0" && char <= "9";

const isSpace = (char: string | undefined): boolean =>
  char === " " || char === "\t" || char === "\n" || char === "\r";

const isIdentifierChar = (char: string | undefined): boolean =>
  char !== undefined &&
  ((char >= "a" && char <= "z") ||
    (char >= "A" && char <= "Z") ||
    isDigit(char) ||
    char === "-" ||
    char === "_" ||
    char === "%");

const peekChar = (cursor: LengthCursor): string | undefined => cursor.text[cursor.index];

const skipSpaces = (cursor: LengthCursor): void => {
  while (isSpace(cursor.text[cursor.index])) cursor.index += 1;
};

const readNumber = (cursor: LengthCursor): number => {
  const start = cursor.index;
  while (isDigit(cursor.text[cursor.index])) cursor.index += 1;
  if (cursor.text[cursor.index] === ".") {
    cursor.index += 1;
    while (isDigit(cursor.text[cursor.index])) cursor.index += 1;
  }
  return cursor.index === start ? Number.NaN : Number(cursor.text.slice(start, cursor.index));
};

const readIdentifier = (cursor: LengthCursor): string => {
  const start = cursor.index;
  while (isIdentifierChar(cursor.text[cursor.index])) cursor.index += 1;
  return cursor.text.slice(start, cursor.index);
};

const scaled = (
  value: number,
  basis: number | undefined,
  unit: string,
  state: LengthState,
  percent: boolean,
): number => {
  if (basis === undefined) {
    state.unit ??= unit;
    return Number.NaN;
  }
  return percent ? (value * basis) / 100 : value * basis;
};

const toPx = (value: number, unit: string, context: LengthContext, state: LengthState): number => {
  switch (unit) {
    case "":
    case "px":
      return value;
    case "rem":
    case "em":
      return value * context.rootFontSizePx;
    case "vw":
      return (value * context.viewportWidthPx) / 100;
    case "vh":
    case "dvh":
    case "svh":
    case "lvh":
      return (value * context.viewportHeightPx) / 100;
    case "vmin":
    case "dvmin":
    case "svmin":
    case "lvmin":
      return (value * Math.min(context.viewportWidthPx, context.viewportHeightPx)) / 100;
    case "vmax":
    case "dvmax":
    case "svmax":
    case "lvmax":
      return (value * Math.max(context.viewportWidthPx, context.viewportHeightPx)) / 100;
    case "%":
      return scaled(value, context.percentBasisPx, "%", state, true);
    case "ch":
      return scaled(value, context.charWidthPx, "ch", state, false);
    case "ex":
      return scaled(value, context.exHeightPx, "ex", state, false);
    case "cqw":
    case "cqi":
      return scaled(value, context.containerWidthPx, unit, state, true);
    case "cqh":
    case "cqb":
      return scaled(value, context.containerHeightPx, unit, state, true);
    default:
      state.unit ??= unit;
      return Number.NaN;
  }
};

function parseSum(
  cursor: LengthCursor,
  context: LengthContext,
  depth: number,
  state: LengthState,
): number {
  let value = parseProduct(cursor, context, depth, state);
  for (;;) {
    skipSpaces(cursor);
    const char = peekChar(cursor);
    if (char !== "+" && char !== "-") return value;
    cursor.index += 1;
    const right = parseProduct(cursor, context, depth, state);
    value = char === "+" ? value + right : value - right;
  }
}

function parseProduct(
  cursor: LengthCursor,
  context: LengthContext,
  depth: number,
  state: LengthState,
): number {
  let value = parseUnary(cursor, context, depth, state);
  for (;;) {
    skipSpaces(cursor);
    const char = peekChar(cursor);
    if (char !== "*" && char !== "/") return value;
    cursor.index += 1;
    const right = parseUnary(cursor, context, depth, state);
    value = char === "*" ? value * right : value / right;
  }
}

function parseUnary(
  cursor: LengthCursor,
  context: LengthContext,
  depth: number,
  state: LengthState,
): number {
  skipSpaces(cursor);
  const char = peekChar(cursor);
  if (char === "+" || char === "-") {
    cursor.index += 1;
    const value = parseUnary(cursor, context, depth, state);
    return char === "-" ? -value : value;
  }
  return parsePrimary(cursor, context, depth, state);
}

function parsePrimary(
  cursor: LengthCursor,
  context: LengthContext,
  depth: number,
  state: LengthState,
): number {
  skipSpaces(cursor);
  const char = peekChar(cursor);

  if (char === "(") {
    cursor.index += 1;
    const value = parseSum(cursor, context, depth, state);
    skipSpaces(cursor);
    if (peekChar(cursor) !== ")") return Number.NaN;
    cursor.index += 1;
    return value;
  }

  if (isDigit(char) || char === ".") {
    const value = readNumber(cursor);
    const unit = readIdentifier(cursor);
    return toPx(value, unit, context, state);
  }

  if (!isIdentifierChar(char)) return Number.NaN;

  const name = readIdentifier(cursor);
  skipSpaces(cursor);
  if (peekChar(cursor) !== "(") return Number.NaN;
  cursor.index += 1;
  return parseFunction(name, cursor, context, depth, state);
}

function parseFunction(
  name: string,
  cursor: LengthCursor,
  context: LengthContext,
  depth: number,
  state: LengthState,
): number {
  switch (name) {
    case "calc": {
      const value = parseSum(cursor, context, depth, state);
      skipSpaces(cursor);
      if (peekChar(cursor) !== ")") return Number.NaN;
      cursor.index += 1;
      return value;
    }
    case "clamp": {
      const args = parseArguments(cursor, context, depth, state);
      if (args.length !== 3) return Number.NaN;
      const [lower, preferred, upper] = args;
      return Math.max(lower, Math.min(preferred, upper));
    }
    case "min":
    case "max": {
      const args = parseArguments(cursor, context, depth, state);
      if (args.length === 0) return Number.NaN;
      return name === "min" ? Math.min(...args) : Math.max(...args);
    }
    case "var":
      return parseVar(cursor, context, depth, state);
    default:
      return Number.NaN;
  }
}

function parseArguments(
  cursor: LengthCursor,
  context: LengthContext,
  depth: number,
  state: LengthState,
): number[] {
  const args: number[] = [];
  for (;;) {
    args.push(parseSum(cursor, context, depth, state));
    skipSpaces(cursor);
    const char = peekChar(cursor);
    if (char === ",") {
      cursor.index += 1;
      continue;
    }
    if (char !== ")") return [Number.NaN];
    cursor.index += 1;
    return args;
  }
}

function parseVar(
  cursor: LengthCursor,
  context: LengthContext,
  depth: number,
  state: LengthState,
): number {
  skipSpaces(cursor);
  const name = readIdentifier(cursor);
  skipSpaces(cursor);

  let fallback: number | null = null;
  if (peekChar(cursor) === ",") {
    cursor.index += 1;
    fallback = parseSum(cursor, context, depth, state);
    skipSpaces(cursor);
  }
  if (peekChar(cursor) !== ")") return Number.NaN;
  cursor.index += 1;

  if (name.startsWith("--") && depth < MAX_VAR_DEPTH) {
    const token = (context.style.getPropertyValue(name) ?? "").trim();
    if (token !== "") {
      const resolved = evaluateAt(token, context, depth + 1, state);
      if (Number.isFinite(resolved)) return resolved;
    }
  }
  return fallback ?? Number.NaN;
}

function evaluateAt(
  raw: string,
  context: LengthContext,
  depth: number,
  state: LengthState,
): number {
  const cursor: LengthCursor = { text: raw, index: 0 };
  const value = parseSum(cursor, context, depth, state);
  skipSpaces(cursor);
  return cursor.index === raw.length ? value : Number.NaN;
}

export const resolveLength = (raw: string, context: LengthContext): LengthResolution => {
  const state: LengthState = { unit: null };
  const px = evaluateAt(raw, context, 0, state);
  return Number.isFinite(px)
    ? { status: "resolved", px }
    : { status: "unresolved", unit: state.unit };
};

export const evaluateLength = (raw: string, context: LengthContext): number => {
  const resolution = resolveLength(raw, context);
  return resolution.status === "resolved" ? resolution.px : Number.NaN;
};

export const buildLengthContext = (style: TokenReader, viewport: ViewportSize): LengthContext => {
  const rootFontSizePx = Number((style.fontSize ?? "").trim().replace(/px$/, ""));
  return {
    style,
    rootFontSizePx:
      Number.isFinite(rootFontSizePx) && rootFontSizePx > 0
        ? rootFontSizePx
        : FALLBACK_ROOT_FONT_SIZE,
    viewportWidthPx: viewport.widthPx,
    viewportHeightPx: viewport.heightPx,
  };
};
