/// <reference types="bun-types" />
import { createHash } from "node:crypto";
import { describe, expect, test } from "bun:test";
import {
  HTTP_MAINNET_URL,
  HTTP_TESTNET_URL,
  WS_MAINNET_URL,
  WS_TESTNET_URL,
} from "@0xsignal/sdk-hyperliquid/endpoints";

import { buildContentSecurityPolicy, collectInlineScriptHashes } from "./content-security-policy";

const connectSources = (policy: string): readonly string[] => {
  const directive = policy.split("; ").find((part) => part.startsWith("connect-src "));
  return directive?.slice("connect-src ".length).split(" ") ?? [];
};

const scriptSources = (policy: string): readonly string[] => {
  const directive = policy.split("; ").find((part) => part.startsWith("script-src "));
  return directive?.slice("script-src ".length).split(" ") ?? [];
};

const origin = (url: string): string => new URL(url).origin;

const sha256 = (value: string): string => createHash("sha256").update(value).digest("base64");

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

  test("keeps script-src at 'self' without hashes", () => {
    expect(scriptSources(buildContentSecurityPolicy())).toEqual(["'self'"]);
  });

  test("appends supplied script hashes to script-src after 'self' in order", () => {
    const policy = buildContentSecurityPolicy("https://example.test", ["hashA", "hashB"]);

    expect(scriptSources(policy)).toEqual(["'self'", "'sha256-hashA'", "'sha256-hashB'"]);
    expect(connectSources(policy).slice(0, 3)).toEqual([
      "'self'",
      "https://example.test",
      "wss://example.test",
    ]);
  });

  test("dedupes script hashes in supplied order", () => {
    const policy = buildContentSecurityPolicy(undefined, ["hashB", "hashA", "hashB"]);

    expect(scriptSources(policy)).toEqual(["'self'", "'sha256-hashB'", "'sha256-hashA'"]);
  });

  test("omits frame-ancestors because meta tags ignore it and nginx enforces it", () => {
    expect(buildContentSecurityPolicy()).not.toContain("frame-ancestors");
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
    ]);
  });
});

describe("collectInlineScriptHashes", () => {
  test("hashes inline script bodies verbatim including surrounding whitespace", () => {
    const body = '\n      var theme = "dark";\n    ';
    const html = `<head><script>${body}</script></head>`;

    expect(collectInlineScriptHashes(html)).toEqual([sha256(body)]);
  });

  test("skips external scripts and non-executable types while hashing executable inline scripts", () => {
    const moduleBody = "\nconst boot = 1;\n";
    const classicBody = "var legacy = 2;";
    const html = [
      `<script src="/assets/app.js"></script>`,
      `<script type="module" src="/src/main.tsx"></script>`,
      `<script type="module">${moduleBody}</script>`,
      `<script type="application/json">{"a":1}</script>`,
      `<script type="importmap">{"imports":{}}</script>`,
      `<script type="text/javascript">${classicBody}</script>`,
    ].join("\n");

    expect(collectInlineScriptHashes(html)).toEqual([sha256(moduleBody), sha256(classicBody)]);
  });

  test("does not treat data-src as a src attribute", () => {
    const body = "window.data = 1;";
    const html = `<script data-src="/ignored.js">${body}</script>`;

    expect(collectInlineScriptHashes(html)).toEqual([sha256(body)]);
  });

  test("dedupes identical scripts and preserves document order", () => {
    const html = [
      `<script>first()</script>`,
      `<script>second()</script>`,
      `<script>first()</script>`,
    ].join("");

    expect(collectInlineScriptHashes(html)).toEqual([sha256("first()"), sha256("second()")]);
  });
});
