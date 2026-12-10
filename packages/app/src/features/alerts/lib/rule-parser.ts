export type ParsedDraft = {
  kind: "price";
  symbol: string;
  op: "gte" | "lte";
  value: number;
} | null;

export interface PartialRule {
  symbol?: string;
  operator?: "above" | "below";
  value?: number;
}

export const MAX_SENTENCE_LENGTH = 240;

const SYMBOL_PATTERN = /^[a-z0-9]{2,6}$/;
const AMOUNT_PATTERN = /^(\d+(?:\.\d+)?)([kmb])?$/;
const LEAD_PATTERN = /(\d+(?:\.\d+)?)\s*(minutes?|mins?|m|hours?|hrs?|h)\b/g;
const BEFORE_PATTERN = /\b(?:before|ahead of|prior to)\b/;

const GTE_WORDS = new Set([
  "above",
  "over",
  "greater",
  "higher",
  "more",
  "least",
  "breaks",
  "break",
  "crosses",
  "cross",
  "hits",
  "hit",
  "reaches",
  "reach",
  "tops",
  "top",
  "exceeds",
  "exceed",
  "surpasses",
  "surpass",
  "climbs",
  "climb",
  "rises",
  "rise",
]);

const LTE_WORDS = new Set([
  "below",
  "under",
  "less",
  "lower",
  "most",
  "drops",
  "drop",
  "falls",
  "fall",
  "dips",
  "dip",
  "sinks",
  "sink",
  "goes",
  "go",
  "declines",
  "decline",
]);

const NOISE = new Set([
  "a",
  "add",
  "after",
  "ahead",
  "alert",
  "alerts",
  "america",
  "american",
  "an",
  "and",
  "are",
  "as",
  "at",
  "au",
  "australia",
  "australian",
  "be",
  "been",
  "before",
  "britain",
  "british",
  "but",
  "buy",
  "by",
  "ca",
  "cad",
  "calendar",
  "can",
  "canada",
  "canadian",
  "chf",
  "china",
  "chinese",
  "ch",
  "cn",
  "cny",
  "could",
  "cpi",
  "create",
  "data",
  "did",
  "do",
  "does",
  "dollar",
  "dollars",
  "ecb",
  "economic",
  "eur",
  "euro",
  "eurozone",
  "events",
  "ez",
  "fed",
  "fomc",
  "for",
  "from",
  "gdp",
  "gbp",
  "had",
  "has",
  "have",
  "high",
  "hour",
  "hours",
  "hr",
  "hrs",
  "if",
  "impact",
  "in",
  "into",
  "is",
  "ism",
  "it",
  "its",
  "japan",
  "japanese",
  "jpy",
  "jp",
  "just",
  "like",
  "long",
  "low",
  "macro",
  "make",
  "me",
  "medium",
  "message",
  "min",
  "mins",
  "minute",
  "minutes",
  "my",
  "need",
  "new",
  "nfp",
  "nonfarm",
  "not",
  "notify",
  "now",
  "nzd",
  "nz",
  "of",
  "on",
  "once",
  "or",
  "payroll",
  "payrolls",
  "pce",
  "ping",
  "please",
  "ppi",
  "price",
  "prices",
  "prior",
  "release",
  "releases",
  "remind",
  "reminder",
  "retail",
  "sales",
  "send",
  "sell",
  "set",
  "short",
  "should",
  "so",
  "soon",
  "swiss",
  "switzerland",
  "tell",
  "text",
  "than",
  "that",
  "the",
  "then",
  "this",
  "to",
  "today",
  "tomorrow",
  "track",
  "trades",
  "trade",
  "uk",
  "unemployment",
  "us",
  "usa",
  "usd",
  "value",
  "want",
  "was",
  "watch",
  "we",
  "were",
  "what",
  "when",
  "whenever",
  "will",
  "with",
  "would",
  "you",
]);

const CONTROL_CHARACTERS = /[\p{Cc}\u2028\u2029\uFEFF]+/gu;
const WHITESPACE_RUN = /\s+/g;

export function sanitizeSentence(input: string): string {
  return input
    .slice(0, MAX_SENTENCE_LENGTH)
    .replaceAll(CONTROL_CHARACTERS, " ")
    .replaceAll(WHITESPACE_RUN, " ")
    .trim();
}

function normalize(input: string): string {
  return input
    .toLowerCase()
    .replaceAll(/(?<=\d),(?=\d{3}(?!\d))/g, "")
    .replaceAll(/([<>]=?)/g, " $1 ")
    .replaceAll(/[^a-z0-9.<>%\s]/g, " ")
    .replaceAll(/\s+/g, " ")
    .trim();
}

function tokenize(normalized: string): string[] {
  return normalized
    .split(" ")
    .map((token) => token.replaceAll(/^\.+|\.+$/g, ""))
    .filter((token) => token.length > 0);
}

function parseAmount(token: string): number | null {
  const match = AMOUNT_PATTERN.exec(token);
  if (match === null) return null;
  const base = Number(match[1]);
  const suffix = match[2];
  const scale =
    suffix === "k" ? 1_000 : suffix === "m" ? 1_000_000 : suffix === "b" ? 1_000_000_000 : 1;
  const value = base * scale;
  return Number.isFinite(value) ? value : null;
}

function findOp(tokens: string[]): "gte" | "lte" | null {
  let op: "gte" | "lte" | null = null;
  for (const token of tokens) {
    const hit =
      token === ">" || token === ">=" || GTE_WORDS.has(token)
        ? "gte"
        : token === "<" || token === "<=" || LTE_WORDS.has(token)
          ? "lte"
          : null;
    if (hit === null) continue;
    if (op !== null && op !== hit) return null;
    op = hit;
  }
  return op;
}

function findSymbol(tokens: string[]): string | null {
  const candidates = new Set<string>();
  for (const token of tokens) {
    if (!SYMBOL_PATTERN.test(token)) continue;
    if (NOISE.has(token) || GTE_WORDS.has(token) || LTE_WORDS.has(token)) continue;
    if (parseAmount(token) !== null) continue;
    candidates.add(token.toUpperCase());
  }
  if (candidates.size !== 1) return null;
  const [symbol] = candidates;
  return symbol ?? null;
}

function parsePriceFields(normalized: string): PartialRule {
  const withoutLeads = BEFORE_PATTERN.test(normalized)
    ? normalized.replaceAll(LEAD_PATTERN, " ")
    : normalized;
  const tokens = tokenize(withoutLeads);
  const fields: PartialRule = {};

  const operator = findOp(tokens);
  if (operator !== null) fields.operator = operator === "gte" ? "above" : "below";

  const values = tokens
    .map((token) => parseAmount(token))
    .filter((value): value is number => value !== null);
  if (values.length === 1) {
    const value = values[0];
    if (value !== undefined) fields.value = value;
  }

  const symbol = findSymbol(tokens);
  if (symbol !== null) fields.symbol = symbol;

  return fields;
}

export function parseRulePartial(input: string): PartialRule {
  const normalized = normalize(sanitizeSentence(input));
  if (normalized.length === 0) return {};
  return parsePriceFields(normalized);
}

/**
 * Turn one typed sentence into a draft. Anything the parser cannot pin down to a
 * single reading returns null, so the caller can ask instead of guessing.
 */
export function parseRule(input: string): ParsedDraft {
  const { symbol, operator, value } = parseRulePartial(input);
  if (symbol === undefined || operator === undefined || value === undefined) return null;
  return { kind: "price", symbol, op: operator === "above" ? "gte" : "lte", value };
}
