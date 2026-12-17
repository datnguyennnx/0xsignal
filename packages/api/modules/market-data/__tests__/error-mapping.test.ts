import { describe, expect, it } from "bun:test";
import { MarketProviderError } from "../index";

import { mapMarketInfraError } from "../error-mapping";

describe("mapMarketInfraError", () => {
  it("maps BAD_REQUEST kind to ValidationError", () => {
    const err = new MarketProviderError({ kind: "BAD_REQUEST", message: "bad request" });
    const result = mapMarketInfraError("fallback")(err);
    expect(result).toMatchObject({ _tag: "ValidationError", message: "bad request" });
  });

  it("maps NOT_FOUND kind to NotFoundError", () => {
    const err = new MarketProviderError({ kind: "NOT_FOUND", message: "not found" });
    const result = mapMarketInfraError("fallback")(err);
    expect(result).toMatchObject({ _tag: "NotFoundError", message: "not found" });
  });

  it("maps UPSTREAM kind to InternalError", () => {
    const err = new MarketProviderError({ kind: "UPSTREAM", message: "upstream error" });
    const result = mapMarketInfraError("fallback")(err);
    expect(result).toMatchObject({ _tag: "InternalError", message: "upstream error" });
  });

  it("maps RATE_LIMITED kind to ServiceUnavailableError", () => {
    const err = new MarketProviderError({ kind: "RATE_LIMITED", message: "rate limited" });
    const result = mapMarketInfraError("fallback")(err);
    expect(result).toMatchObject({ _tag: "ServiceUnavailableError", message: "rate limited" });
  });

  it("maps INTERNAL kind to InternalError", () => {
    const err = new MarketProviderError({ kind: "INTERNAL", message: "internal error" });
    const result = mapMarketInfraError("fallback")(err);
    expect(result).toMatchObject({ _tag: "InternalError", message: "internal error" });
  });

  it("falls back to fallbackMessage for unrecognized kind", () => {
    const err = new MarketProviderError({ kind: "BAD_REQUEST", message: "original" });
    // Simulate a kind outside the declared union to exercise the fallback branch.
    Object.assign(err, { kind: "UNRECOGNIZED" });
    const result = mapMarketInfraError("fallback message")(err);
    expect(result).toMatchObject({ _tag: "InternalError", message: "fallback message" });
  });
});
