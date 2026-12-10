import { isRecord } from "@/core/utils/identity";

export const AUTH_OK = "auth:ok";
export const AUTH_ERROR = "auth:error";

export type AuthProvider = "google" | "github";

export type AuthPopupMessage =
  | { readonly type: typeof AUTH_OK }
  | { readonly type: typeof AUTH_ERROR; readonly message: string };

export type AuthPopupResult =
  | { readonly kind: "ok" }
  | { readonly kind: "error"; readonly message: string }
  | { readonly kind: "blocked"; readonly url: string }
  | { readonly kind: "timeout"; readonly url: string }
  | { readonly kind: "closed" }
  | { readonly kind: "cancelled" };

export interface OpenAuthPopupOptions {
  readonly timeoutMs?: number;
  readonly signal?: AbortSignal;
}

const AUTH_PATHS: Record<AuthProvider, string> = {
  google: "/api/auth/google/login",
  github: "/api/auth/github/login",
};

const POPUP_NAME = "0xsignal-auth";
const POPUP_WIDTH = 460;
const POPUP_HEIGHT = 640;
const DEFAULT_TIMEOUT_MS = 120_000;
const CLOSE_POLL_MS = 500;
const CLOSE_GRACE_MS = 750;

export function authLoginUrl(provider: AuthProvider): string {
  return AUTH_PATHS[provider];
}

function readMessage(value: unknown): AuthPopupMessage | null {
  if (!isRecord(value)) return null;
  if (value["type"] === AUTH_OK) return { type: AUTH_OK };
  if (value["type"] === AUTH_ERROR) {
    const message = value["message"];
    return {
      type: AUTH_ERROR,
      message: typeof message === "string" ? message : "Sign-in failed.",
    };
  }
  return null;
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function popupFeatures(): string {
  const width = POPUP_WIDTH;
  const height = POPUP_HEIGHT;
  const viewportWidth = finiteOr(window.outerWidth, width);
  const viewportHeight = finiteOr(window.outerHeight, height);
  const left = Math.max(0, Math.round(finiteOr(window.screenX, 0) + (viewportWidth - width) / 2));
  const top = Math.max(0, Math.round(finiteOr(window.screenY, 0) + (viewportHeight - height) / 2));
  return `popup=yes,width=${width},height=${height},left=${left},top=${top}`;
}

function closePopup(popup: Window): void {
  if (!popup.closed) popup.close();
}

function sameOriginOpener(): Record<string, unknown> | null {
  const opener: unknown = Reflect.get(window, "opener");
  if (!isRecord(opener)) return null;
  try {
    const location: unknown = Reflect.get(opener, "location");
    if (!isRecord(location) || location["origin"] !== window.location.origin) return null;
  } catch {
    return null;
  }
  return opener;
}

export function postAuthResultToOpener(message: AuthPopupMessage): boolean {
  const opener = sameOriginOpener();
  if (opener === null) return false;
  const postMessage: unknown = Reflect.get(opener, "postMessage");
  if (typeof postMessage !== "function") return false;
  Reflect.apply(postMessage, opener, [message, window.location.origin]);
  return true;
}

export function isOpenedByApp(): boolean {
  return sameOriginOpener() !== null;
}

export function openAuthPopup(
  provider: AuthProvider,
  options: OpenAuthPopupOptions = {},
): Promise<AuthPopupResult> {
  const url = authLoginUrl(provider);
  if (typeof window === "undefined") return Promise.resolve({ kind: "blocked", url });

  const opened = window.open(url, POPUP_NAME, popupFeatures());
  if (opened === null) return Promise.resolve({ kind: "blocked", url });
  const popup = opened;

  return new Promise<AuthPopupResult>((resolve) => {
    let settled = false;
    let closedTimer: number | undefined;

    function settle(result: AuthPopupResult): void {
      if (settled) return;
      settled = true;
      window.removeEventListener("message", onMessage);
      window.clearTimeout(timeoutTimer);
      window.clearTimeout(closedTimer);
      window.clearInterval(closePoll);
      options.signal?.removeEventListener("abort", onAbort);
      resolve(result);
    }

    function onMessage(event: MessageEvent): void {
      if (event.origin !== window.location.origin) return;
      const message = readMessage(event.data);
      if (message === null) return;
      settle(
        message.type === AUTH_OK ? { kind: "ok" } : { kind: "error", message: message.message },
      );
    }

    function onAbort(): void {
      closePopup(popup);
      settle({ kind: "cancelled" });
    }

    const closePoll = window.setInterval(() => {
      if (!popup.closed || closedTimer !== undefined) return;
      closedTimer = window.setTimeout(() => {
        settle({ kind: "closed" });
      }, CLOSE_GRACE_MS);
    }, CLOSE_POLL_MS);

    const timeoutTimer = window.setTimeout(() => {
      closePopup(popup);
      settle({ kind: "timeout", url });
    }, options.timeoutMs ?? DEFAULT_TIMEOUT_MS);

    if (options.signal?.aborted === true) {
      onAbort();
      return;
    }

    window.addEventListener("message", onMessage);
    options.signal?.addEventListener("abort", onAbort);
  });
}
