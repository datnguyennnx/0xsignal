/**
 * @hyperliquid-api (core) POST /info, POST /exchange
 * @docs https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api
 */

import { ValidationError } from "./errors";

declare const addressSymbol: unique symbol;
declare const hexSymbol: unique symbol;
declare const decimalSymbol: unique symbol;
declare const cloidSymbol: unique symbol;
declare const wirePxSymbol: unique symbol;
declare const wireSzSymbol: unique symbol;

export type Address = string & { readonly __brand: typeof addressSymbol };
export type Hex = string & { readonly __brand: typeof hexSymbol };
export type DecimalString = string & { readonly __brand: typeof decimalSymbol };
export type Cloid = string & { readonly __brand: typeof cloidSymbol };
export type WirePx = string & { readonly __brand: typeof wirePxSymbol };
export type WireSz = string & { readonly __brand: typeof wireSzSymbol };

const addressPattern = /^0x[0-9a-fA-F]{40}$/;
const hexPattern = /^0x[0-9a-fA-F]*$/;
const decimalPattern = /^-?\d+(\.\d+)?$/;
const cloidPattern = /^0x[0-9a-fA-F]{32}$/;

const isAddress = (u: string): u is Address => addressPattern.test(u);
const isHex = (u: string): u is Hex => hexPattern.test(u);
export const isDecimal = (u: string): u is DecimalString => decimalPattern.test(u);
const isCloid = (u: string): u is Cloid => cloidPattern.test(u);

export const asAddress = (u: string): Address => {
  if (!isAddress(u)) throw new ValidationError("address", "0x-prefixed 40 hex characters");
  return u;
};

export const asHex = (u: string): Hex => {
  if (!isHex(u)) throw new ValidationError("hex", "0x-prefixed hex string");
  return u;
};

export const asDecimal = (u: string): DecimalString => {
  if (!isDecimal(u)) throw new ValidationError("decimal", "decimal string");
  return u;
};

export const asCloid = (u: string): Cloid => {
  if (!isCloid(u)) throw new ValidationError("cloid", "0x-prefixed 32 hex characters");
  return u.toLowerCase() as Cloid;
};
