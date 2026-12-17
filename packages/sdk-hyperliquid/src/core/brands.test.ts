import { describe, expect, test } from "bun:test";
import { asCloid } from "./brands";
import { ValidationError } from "./errors";

const captureValidationError = (input: string): ValidationError => {
  try {
    asCloid(input);
  } catch (error) {
    if (error instanceof ValidationError) return error;
    throw error;
  }
  throw new Error(`expected asCloid(${input}) to throw`);
};

const expectCloidValidationError = (input: string): ValidationError => {
  const error = captureValidationError(input);
  expect(error).toBeInstanceOf(ValidationError);
  expect(error.path).toBe("cloid");
  expect(error.code).toBe("VALIDATION");
  return error;
};

describe("asCloid", () => {
  test("lowercases an uppercase cloid", () => {
    expect(String(asCloid("0xAB12AB12AB12AB12AB12AB12AB12AB12"))).toBe(
      "0xab12ab12ab12ab12ab12ab12ab12ab12",
    );
  });

  test("lowercases a mixed-case cloid", () => {
    expect(String(asCloid("0xAb12aB12Ab12aB12Ab12aB12Ab12aB12"))).toBe(
      "0xab12ab12ab12ab12ab12ab12ab12ab12",
    );
  });

  test("keeps an already-lowercase cloid unchanged", () => {
    expect(String(asCloid("0xab12ab12ab12ab12ab12ab12ab12ab12"))).toBe(
      "0xab12ab12ab12ab12ab12ab12ab12ab12",
    );
  });

  test("throws for a dashed UUID cloid", () => {
    expectCloidValidationError("0x12345678-1234-1234-1234-123456789abc");
  });

  test("throws for a cloid that is too short", () => {
    expectCloidValidationError("0xab12");
  });

  test("throws for a cloid with a non-hex character", () => {
    expectCloidValidationError("0xgb12ab12ab12ab12ab12ab12ab12ab12");
  });

  test("throws for a cloid missing the 0x prefix", () => {
    expectCloidValidationError("ab12ab12ab12ab12ab12ab12ab12ab12");
  });
});
