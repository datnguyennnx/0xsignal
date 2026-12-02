import { HTTP_MAINNET_URL, WS_MAINNET_URL } from "@0xsignal/sdk-hyperliquid/endpoints";

/** CSP connect-src entries are origins; the websocket endpoint constant carries a `/ws` path. */
function connectOrigin(url: string): string {
  return new URL(url).origin;
}

/** Relay hosts reuse the sdk websocket scheme so the scheme has one source. */
const WS_SCHEME = new URL(WS_MAINNET_URL).protocol;

const wsOrigin = (host: string): string => `${WS_SCHEME}//${host}`;

const STATIC_CONNECT_SOURCES = [
  connectOrigin(HTTP_MAINNET_URL),
  connectOrigin(WS_MAINNET_URL),
  "https://rpc.walletconnect.com",
  wsOrigin("relay.walletconnect.com"),
  wsOrigin("relay.walletconnect.org"),
  "https://*.llamarpc.com",
  "https://arb1.arbitrum.io",
];

/** Derives http and ws origins from the configured API URL; relative URLs keep `'self'`. */
function apiConnectSources(rawApiUrl: string | undefined): readonly string[] {
  const trimmed = rawApiUrl?.trim();
  if (trimmed === undefined || trimmed === "" || !/^https?:\/\//i.test(trimmed)) return [];
  const url = new URL(trimmed);
  const wsProtocol = url.protocol === "https:" ? "wss:" : "ws:";
  return [url.origin, `${wsProtocol}//${url.host}`];
}

function policyDirectives(rawApiUrl?: string): readonly string[] {
  const connectSources = ["'self'", ...apiConnectSources(rawApiUrl), ...STATIC_CONNECT_SOURCES];
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https://app.hyperliquid.xyz https://*.walletconnect.com https://*.walletconnect.org",
    "font-src 'self' data:",
    `connect-src ${connectSources.join(" ")}`,
    "frame-src 'self' https://verify.walletconnect.com https://verify.walletconnect.org",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];
}

export function buildContentSecurityPolicy(rawApiUrl?: string): string {
  return policyDirectives(rawApiUrl).join("; ");
}
