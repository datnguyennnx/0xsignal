/**
 * Reading each token through its own `getComputedStyle` call forces a style recalc per token;
 * token consumers share this helper so a theme re-resolve is a single read.
 */

export function readRootStyle(): CSSStyleDeclaration | null {
  if (typeof document === "undefined") return null;
  return getComputedStyle(document.documentElement);
}

export function readFirstRootToken(tokens: readonly string[]): string {
  const style = readRootStyle();
  if (style === null) return "";
  for (const token of tokens) {
    const value = style.getPropertyValue(token).trim();
    if (value !== "") return value;
  }
  return "";
}

export function readRootToken(token: string): string {
  return readFirstRootToken([token]);
}
