/**
 * @hyperliquid-api (core) POST /info, POST /exchange
 * @docs https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api
 */

import type { DecimalString } from "./brands";
import { ValidationError } from "./errors";

const decimalPattern = /^-?\d+(\.\d+)?$/;

export function cast<T>(u: unknown, path: string): T {
  if (u === undefined) throw new ValidationError(path, "defined");
  return u as T;
}

export const obj = (u: unknown, path: string): Record<string, unknown> => {
  if (typeof u !== "object" || u === null || Array.isArray(u)) {
    throw new ValidationError(path, "object");
  }
  return u as Record<string, unknown>;
};

export const arr = (u: unknown, path: string): readonly unknown[] => {
  if (!Array.isArray(u)) throw new ValidationError(path, "array");
  return u;
};

export const str = (u: unknown, path: string): string => {
  if (typeof u !== "string") throw new ValidationError(path, "string");
  return u;
};

export const num = (u: unknown, path: string): number => {
  if (typeof u !== "number" || !Number.isFinite(u))
    throw new ValidationError(path, "finite number");
  return u;
};

export const bool = (u: unknown, path: string): boolean => {
  if (typeof u !== "boolean") throw new ValidationError(path, "boolean");
  return u;
};

export const nullable =
  <T>(parse: (u: unknown, path: string) => T) =>
  (u: unknown, path: string): T | null =>
    u === null ? null : parse(u, path);

export const decimal = (u: unknown, path: string): DecimalString => {
  const s = str(u, path);
  if (!decimalPattern.test(s)) throw new ValidationError(path, "decimal string");
  return s as DecimalString;
};
