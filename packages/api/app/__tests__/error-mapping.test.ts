import { describe, expect, it } from "bun:test";
import { API_ERROR_CODES, isApiErrorCode } from "@0xsignal/shared";
import { errorResponse } from "../../platform/http/error-response";
import { mapServiceError } from "../error-mapping";

const plainObject = (code?: unknown) => ({
  status: 400,
  message: "upstream rejected the request",
  code,
});

describe("plain-object error codes", () => {
  it("drops a code the client cannot act on", async () => {
    const mapped = mapServiceError(plainObject("NOT_A_WIRE_CODE"));

    expect(mapped.status).toBe(400);
    expect(mapped.message).toBe("upstream rejected the request");
    expect(mapped.retryable).toBe(false);
    expect(mapped.code).toBeUndefined();

    const body: unknown = await errorResponse(mapped, {}).json();
    expect(body).not.toHaveProperty("code");
  });

  it("keeps a known code unchanged", () => {
    const mapped = mapServiceError({
      status: 404,
      message: "missing",
      code: API_ERROR_CODES.notFound,
    });

    expect(mapped.status).toBe(404);
    expect(mapped.code).toBe(API_ERROR_CODES.notFound);
  });

  it("keeps a plain object without a code code-less", () => {
    expect(mapServiceError({ status: 500, message: "boom" }).code).toBeUndefined();
  });

  it("never emits a code outside the shared union", () => {
    for (const code of ["BOGUS", "", "internal_error", 42, null, { nested: true }]) {
      const mapped = mapServiceError(plainObject(code));

      expect(mapped.code === undefined || isApiErrorCode(mapped.code)).toBe(true);
    }
  });

  it("still maps a raw 429 to a 503 service unavailable", () => {
    const mapped = mapServiceError({ status: 429, message: "slow down" });

    expect(mapped.status).toBe(503);
    expect(mapped.code).toBe(API_ERROR_CODES.serviceUnavailable);
    expect(mapped.retryable).toBe(true);
  });
});
