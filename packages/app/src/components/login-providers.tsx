import { useEffect, useRef, useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";

import { Github, Google } from "@/components/icons/brands";
import { Button } from "@/components/ui/button";
import {
  CONNECT_ICON_TILE_CLASS,
  ConnectOptionRow,
  type ConnectOptionRowProps,
} from "@/components/wallet-connect-options";
import { clearPendingWalletLink, useWalletLinkRetry } from "@/components/use-wallet-connect";
import { openAuthPopup, type AuthProvider } from "@/lib/auth-popup";
import { queryKeys } from "@/lib/query-keys";
import { useAuthStore } from "@/stores/use-auth-store";

export type AuthPanelState =
  | { readonly kind: "idle" }
  | { readonly kind: "opening"; readonly provider: AuthProvider }
  | { readonly kind: "verifying"; readonly provider: AuthProvider }
  | { readonly kind: "error"; readonly provider: AuthProvider | null; readonly message: string }
  | {
      readonly kind: "fallback";
      readonly provider: AuthProvider;
      readonly url: string;
      readonly message: string;
    };

const PROVIDERS = [
  { id: "google", label: "Google", icon: Google, iconClassName: undefined },
  { id: "github", label: "GitHub", icon: Github, iconClassName: "dark:invert" },
] as const;

const PROVIDER_LABELS: Record<AuthProvider, string> = {
  google: "Google",
  github: "GitHub",
};

const HEADING_CLASS = "type-title font-semibold text-balance";
const BODY_CLASS = "type-body text-pretty text-muted-foreground";
const VERIFY_TIMEOUT_MS = 10_000;

function waitForAuthentication(timeoutMs: number, signal?: AbortSignal): Promise<boolean> {
  if (useAuthStore.getState().isAuthenticated) return Promise.resolve(true);
  if (signal?.aborted === true) return Promise.resolve(false);

  return new Promise<boolean>((resolve) => {
    let settled = false;
    let timer: number | undefined;
    let unsubscribe: (() => void) | undefined;

    function finish(authenticated: boolean): void {
      if (settled) return;
      settled = true;
      if (timer !== undefined) window.clearTimeout(timer);
      unsubscribe?.();
      signal?.removeEventListener("abort", onAbort);
      resolve(authenticated);
    }

    function onAbort(): void {
      finish(false);
    }

    timer = window.setTimeout(() => {
      finish(false);
    }, timeoutMs);

    unsubscribe = useAuthStore.subscribe(
      (state) => state.isAuthenticated,
      (authenticated) => {
        if (authenticated) finish(true);
      },
    );
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

interface SignInPanel {
  readonly isAuthenticated: boolean;
  readonly state: AuthPanelState;
  readonly start: (provider: AuthProvider) => void;
  readonly cancel: () => void;
}

export function useSignInPanel(): SignInPanel {
  const queryClient = useQueryClient();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const [state, setState] = useState<AuthPanelState>({ kind: "idle" });
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      controllerRef.current?.abort();
      clearPendingWalletLink();
    },
    [],
  );

  const start = (provider: AuthProvider): void => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setState({ kind: "opening", provider });

    void (async () => {
      const result = await openAuthPopup(provider, { signal: controller.signal });
      if (controller.signal.aborted) return;

      if (result.kind === "ok") {
        setState({ kind: "verifying", provider });
        useAuthStore.getState().initialize();
        const authenticated = await waitForAuthentication(VERIFY_TIMEOUT_MS, controller.signal);
        if (controller.signal.aborted) return;
        if (!authenticated) {
          setState({
            kind: "error",
            provider,
            message: "We couldn't confirm your sign-in. Try again.",
          });
          return;
        }
        setState({ kind: "idle" });
        void queryClient.invalidateQueries({ queryKey: queryKeys.user.all });
        return;
      }

      if (result.kind === "blocked") {
        setState({
          kind: "fallback",
          provider,
          url: result.url,
          message: "Your browser blocked the sign-in window.",
        });
        return;
      }

      if (result.kind === "timeout") {
        setState({
          kind: "fallback",
          provider,
          url: result.url,
          message: "The sign-in window timed out.",
        });
        return;
      }

      if (result.kind === "error") {
        setState({ kind: "error", provider, message: result.message });
        return;
      }

      if (result.kind === "closed") {
        setState({
          kind: "error",
          provider,
          message: "The sign-in window closed before you finished.",
        });
        return;
      }

      setState({ kind: "idle" });
    })().finally(() => {
      if (controllerRef.current === controller) controllerRef.current = null;
    });
  };

  const cancel = (): void => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setState({ kind: "idle" });
  };

  return { isAuthenticated, state, start, cancel };
}

export function WalletLinkRetryMount() {
  useWalletLinkRetry();
  return null;
}

export function SocialOptionRow({
  provider,
  ...row
}: { readonly provider: AuthProvider } & Omit<ConnectOptionRowProps, "children">) {
  const entry = providerEntry(provider);
  const Icon = entry.icon;

  return (
    <ConnectOptionRow {...row}>
      <span className={CONNECT_ICON_TILE_CLASS}>
        <Icon
          aria-hidden="true"
          className={`size-(--icon-lg) shrink-0 ${entry.iconClassName ?? ""}`}
        />
      </span>
      <span className="min-w-0 flex-1 truncate type-control font-medium">
        Continue with {entry.label}
      </span>
    </ConnectOptionRow>
  );
}

interface SocialDetailProps {
  readonly provider: AuthProvider;
  readonly state: AuthPanelState;
  readonly isAuthenticated: boolean;
  readonly onRetry: () => void;
  readonly onCancel: () => void;
}

export function SocialDetail({
  provider,
  state,
  isAuthenticated,
  onRetry,
  onCancel,
}: SocialDetailProps) {
  const user = useAuthStore((store) => store.user);
  const entry = providerEntry(provider);
  const Icon = entry.icon;
  const label = PROVIDER_LABELS[provider];

  const icon = (
    <span className={CONNECT_ICON_TILE_CLASS}>
      <Icon
        aria-hidden="true"
        className={`size-(--icon-lg) shrink-0 ${entry.iconClassName ?? ""}`}
      />
    </span>
  );

  if (state.kind === "opening") {
    return (
      <DetailShell icon={icon}>
        <DetailHeading>
          <Loader2 aria-hidden="true" className="size-icon animate-spin" />
          <h3 className={HEADING_CLASS}>Opening {label}…</h3>
        </DetailHeading>
        <p className={BODY_CLASS}>The sign-in window is open. This dialog stays right here.</p>
        <DetailActions>
          <Button variant="secondary" size="md" onClick={onRetry}>
            Retry
          </Button>
          <Button variant="outline" size="md" onClick={onCancel}>
            Cancel
          </Button>
        </DetailActions>
      </DetailShell>
    );
  }

  if (state.kind === "verifying") {
    return (
      <DetailShell icon={icon}>
        <DetailHeading>
          <Loader2 aria-hidden="true" className="size-icon animate-spin" />
          <h3 className={HEADING_CLASS}>Signing you in…</h3>
        </DetailHeading>
        <p className={BODY_CLASS}>Confirming your session.</p>
        <DetailActions>
          <Button variant="outline" size="md" onClick={onCancel}>
            Cancel
          </Button>
        </DetailActions>
      </DetailShell>
    );
  }

  if (state.kind === "fallback") {
    return (
      <DetailShell icon={icon}>
        <h3 className={HEADING_CLASS}>Continue in a new tab</h3>
        <p className={BODY_CLASS}>{state.message}</p>
        <DetailActions>
          <Button
            variant="secondary"
            size="md"
            nativeButton={false}
            render={
              <a href={state.url} target="_blank" rel="noreferrer">
                Open {label} sign-in in a new tab
              </a>
            }
          />
          <Button variant="outline" size="md" onClick={onRetry}>
            Retry
          </Button>
        </DetailActions>
      </DetailShell>
    );
  }

  if (state.kind === "error") {
    return (
      <DetailShell icon={icon}>
        <h3 className={HEADING_CLASS}>Sign-in didn&apos;t finish</h3>
        <p className={BODY_CLASS}>{state.message}</p>
        <DetailActions>
          <Button variant="secondary" size="md" onClick={onRetry}>
            Retry
          </Button>
        </DetailActions>
      </DetailShell>
    );
  }

  if (isAuthenticated) {
    return (
      <DetailShell icon={icon}>
        <h3 className={HEADING_CLASS}>Signed in with {label}</h3>
        <p className={BODY_CLASS}>
          {user?.displayName ?? user?.userId ?? "Your account is ready."}
        </p>
      </DetailShell>
    );
  }

  return (
    <DetailShell icon={icon}>
      <h3 className={HEADING_CLASS}>Continue with {label}</h3>
      <p className={BODY_CLASS}>Sign-in opens in its own window. This dialog stays right here.</p>
      <DetailActions>
        <Button variant="secondary" size="md" onClick={onRetry}>
          Start sign-in
        </Button>
      </DetailActions>
    </DetailShell>
  );
}

function DetailShell({
  icon,
  children,
}: {
  readonly icon: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <div className="m-auto flex w-full max-w-(--measure-form) flex-col items-center gap-(--space-3) text-center">
      {icon}
      {children}
    </div>
  );
}

function DetailHeading({ children }: { readonly children: ReactNode }) {
  return <div className="flex items-center justify-center gap-2">{children}</div>;
}

function DetailActions({ children }: { readonly children: ReactNode }) {
  return <div className="flex w-full flex-col gap-inline">{children}</div>;
}

export function AccountIdentity() {
  const user = useAuthStore((state) => state.user);
  const signOut = useAuthStore((state) => state.signOut);
  const name = user?.displayName ?? user?.userId ?? "Signed in";
  const provider = user === null ? null : providerName(user.provider);

  return (
    <div className="flex flex-col gap-inline">
      <div className="flex min-w-0 flex-col">
        <p className="truncate type-control font-medium">{name}</p>
        {provider !== null && (
          <p className="truncate type-label text-muted-foreground">Signed in with {provider}</p>
        )}
      </div>
      <Button
        variant="outline"
        size="md"
        className="w-full"
        onClick={() => {
          void signOut();
        }}
      >
        Sign out
      </Button>
    </div>
  );
}

export function WalletLinkNotice({
  busy,
  onSelect,
}: {
  readonly busy: boolean;
  readonly onSelect: (provider: AuthProvider) => void;
}) {
  return (
    <div aria-live="polite" aria-atomic="true" className="flex flex-col gap-inline">
      <p className="type-control leading-snug font-medium">
        Wallet connected. Sign in to link it to your account.
      </p>
      <div className="flex w-full flex-col gap-inline">
        {PROVIDERS.map((provider) => (
          <Button
            key={provider.id}
            variant="outline"
            size="md"
            className="w-full"
            disabled={busy}
            onClick={() => {
              onSelect(provider.id);
            }}
          >
            <provider.icon className={`size-icon shrink-0 ${provider.iconClassName ?? ""}`} />
            Sign in with {provider.label}
          </Button>
        ))}
      </div>
    </div>
  );
}

function providerEntry(provider: AuthProvider): (typeof PROVIDERS)[number] {
  return provider === "google" ? PROVIDERS[0] : PROVIDERS[1];
}

function providerName(provider: string): string {
  return provider.charAt(0).toUpperCase() + provider.slice(1);
}
