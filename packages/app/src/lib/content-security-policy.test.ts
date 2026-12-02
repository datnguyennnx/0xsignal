/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import {
  HTTP_MAINNET_URL,
  HTTP_TESTNET_URL,
  WS_MAINNET_URL,
  WS_TESTNET_URL,
} from "@0xsignal/sdk-hyperliquid/endpoints";

import { buildContentSecurityPolicy } from "./content-security-policy";

const connectSources = (policy: string): readonly string[] => {
  const directive = policy.split("; ").find((part) => part.startsWith("connect-src "));
  return directive?.slice("connect-src ".length).split(" ") ?? [];
};

const origin = (url: string): string => new URL(url).origin;

describe("buildContentSecurityPolicy", () => {
  test("allows the sdk-derived Hyperliquid http and ws origins", () => {
    const sources = connectSources(buildContentSecurityPolicy());

    expect(sources).toContain(origin(HTTP_MAINNET_URL));
    expect(sources).toContain(origin(WS_MAINNET_URL));
  });

  test("leaves the testnet endpoints out unless the configured API URL is testnet", () => {
    const sources = connectSources(buildContentSecurityPolicy());

    expect(sources).not.toContain(origin(HTTP_TESTNET_URL));
    expect(sources).not.toContain(origin(WS_TESTNET_URL));
  });

  test("keeps the existing relay connect sources", () => {
    const sources = connectSources(buildContentSecurityPolicy());

    expect(sources).toContain("https://rpc.walletconnect.com");
    expect(sources).toContain("wss://relay.walletconnect.com");
    expect(sources).toContain("wss://relay.walletconnect.org");
  });

  test("keeps the configured API origin and its websocket counterpart after 'self'", () => {
    const sources = connectSources(buildContentSecurityPolicy("https://example.test"));

    expect(sources.slice(0, 3)).toEqual(["'self'", "https://example.test", "wss://example.test"]);
  });

  test("keeps every directive", () => {
    const names = buildContentSecurityPolicy()
      .split("; ")
      .map((part) => part.split(" ")[0]);

    expect(names).toEqual([
      "default-src",
      "script-src",
      "style-src",
      "img-src",
      "font-src",
      "connect-src",
      "frame-src",
      "object-src",
      "base-uri",
      "form-action",
      "frame-ancestors",
    ]);
  });
});
