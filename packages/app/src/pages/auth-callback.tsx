import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/services/api";
import { useAuthStore } from "@/stores/use-auth-store";
import { queryKeys } from "@/lib/query-keys";
import { ErrorState } from "@/components/error-state";
import {
  AUTH_ERROR,
  AUTH_OK,
  isOpenedByApp,
  postAuthResultToOpener,
  type AuthPopupMessage,
} from "@/lib/auth-popup";
import { isAborted } from "@/pages/auth-callback-utils";
import { defaultInstrumentPath } from "@/lib/route-registry";

function readCode(): string | null {
  const code = new URLSearchParams(window.location.search).get("code");
  return code === null || code === "" ? null : code;
}

/** Loads the profile the stored token belongs to; a rejection must reach the page. */
async function loadProfile(signal?: AbortSignal): Promise<void> {
  const profile = await api.getAuthMe();
  if (isAborted(signal)) return;
  useAuthStore.getState().setUser({
    userId: profile.userId,
    provider: profile.provider,
    avatarUrl: profile.avatarUrl,
    displayName: profile.displayName,
  });
  await useAuthStore.getState().refreshWalletStatus();
}

/**
 * One owner for the exchange → token → profile → wallet sequence.
 * `code` is null on retry: the token is stored, so only the profile step re-runs.
 */
async function completeSignIn(code: string | null, signal?: AbortSignal): Promise<boolean> {
  if (code !== null) {
    const data = await api.exchangeCode(code);
    if (isAborted(signal)) return false;
    if (!data.accessToken) throw new Error("Sign-in response did not include an access token.");

    useAuthStore.getState().setToken(data.accessToken);
  }

  await loadProfile(signal);
  return !isAborted(signal);
}

export function AuthCallbackPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const controllerRef = useRef<AbortController | null>(null);
  const [isPopup] = useState(isOpenedByApp);
  const hasSession = useAuthStore((state) => state.token !== null);

  const finishInPopup = useCallback((message: AuthPopupMessage) => {
    postAuthResultToOpener(message);
    window.close();
  }, []);

  const { mutate, error, reset } = useMutation({
    mutationFn: (code: string | null) => {
      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;
      return completeSignIn(code, controller.signal);
    },
    onSuccess: (completed) => {
      if (!completed) return;
      if (isPopup) {
        finishInPopup({ type: AUTH_OK });
        return;
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.user.all });
      void navigate(defaultInstrumentPath(), { replace: true });
    },
  });

  const run = useCallback(() => {
    const code = readCode();
    if (code === null) {
      if (isPopup) {
        finishInPopup({ type: AUTH_ERROR, message: "The sign-in response was incomplete." });
        return;
      }
      void navigate(defaultInstrumentPath(), { replace: true });
      return;
    }
    mutate(code);
  }, [finishInPopup, isPopup, navigate, mutate]);

  const retry = useCallback(() => {
    reset();
    if (useAuthStore.getState().token !== null) {
      mutate(null);
      return;
    }
    run();
  }, [mutate, reset, run]);

  useEffect(() => {
    run();
    return () => {
      controllerRef.current?.abort();
    };
  }, [run]);

  useEffect(() => {
    if (!isPopup || error === null) return;
    finishInPopup({
      type: AUTH_ERROR,
      message: error instanceof Error ? error.message : "Unable to complete sign-in.",
    });
  }, [error, finishInPopup, isPopup]);

  if (isPopup) return null;
  if (error === null) return null;

  return hasSession ? (
    <ErrorState
      title="Profile unavailable"
      description="You are signed in, but your profile did not load. Retry to finish signing in."
      retryAction={retry}
      className="min-h-dvh"
    />
  ) : (
    <ErrorState
      title="Authentication failed"
      description="Unable to complete sign-in. Try again."
      retryAction={retry}
      className="min-h-dvh"
    />
  );
}
