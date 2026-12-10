export const DEFAULT_INSTRUMENT_PATH = "/trade/BTC";
export const LOGIN_PATH = "/login";
export const AUTH_CALLBACK_PATH = "/auth/callback";
export const REFRESH_TOKEN_PATH = "/auth/refresh";

export const BOOTSTRAP_SKIP_PATHS: readonly string[] = [LOGIN_PATH, AUTH_CALLBACK_PATH];

const bootstrapSkipPaths = new Set(BOOTSTRAP_SKIP_PATHS);

type RedirectSource = "/trade";

const ROUTE_REDIRECTS: Readonly<Record<RedirectSource, string>> = {
  "/trade": DEFAULT_INSTRUMENT_PATH,
};

const authedApiRoots: string[] = [];

export const AUTHED_PREFIXES: readonly string[] = authedApiRoots;

export function defaultInstrumentPath(): string {
  return DEFAULT_INSTRUMENT_PATH;
}

export function loginPath(): string {
  return LOGIN_PATH;
}

export function refreshTokenPath(): string {
  return REFRESH_TOKEN_PATH;
}

export function redirectTargetFor(path: RedirectSource): string {
  return ROUTE_REDIRECTS[path];
}

export function isBootstrapSkipPath(pathname: string): boolean {
  return bootstrapSkipPaths.has(pathname);
}

export function registerAuthedApiRoot(root: string): void {
  if (!authedApiRoots.includes(root)) authedApiRoots.push(root);
}

export function isAuthedApiPath(url: string): boolean {
  const path = url.startsWith("http") ? new URL(url).pathname : url;
  return AUTHED_PREFIXES.some((prefix) => {
    const normalizedPrefix = prefix.startsWith("/") ? prefix : `/${prefix}`;
    return (
      path.startsWith(`${normalizedPrefix}/`) ||
      path === normalizedPrefix ||
      path.startsWith(`/api${normalizedPrefix}`) ||
      path.startsWith(`/api${normalizedPrefix}/`)
    );
  });
}
