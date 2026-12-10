import { useQuery } from "@tanstack/react-query";
import { parseInstrument } from "@/core/utils/instrument";
import { queryKeys } from "@/lib/query-keys";

const HYPERLIQUID_COIN_ICON_BASE = "https://app.hyperliquid.xyz/coins";

export function getSymbolLogoUrl(symbol: string): string | null {
  const input = symbol.trim().toUpperCase();
  if (input === "" || input.startsWith("@")) return null;

  const instrument = parseInstrument(input);
  if (instrument.symbol.startsWith("@")) return null;

  const usesRawInput =
    instrument.symbol === "" ||
    (instrument.kind === "perp" &&
      input.endsWith("USD") &&
      input !== instrument.symbol.toUpperCase());
  const coin = usesRawInput ? input : instrument.symbol;
  return `${HYPERLIQUID_COIN_ICON_BASE}/${coin}.svg`;
}

const LOGO_PROBE_TIMEOUT_MS = 1500;

async function probeImageUrl(url: string): Promise<string | null> {
  try {
    const ok = await new Promise<boolean>((resolve) => {
      const img = new Image();
      let timer: ReturnType<typeof setTimeout> | null = null;

      const onLoad = (): void => {
        if (timer !== null) clearTimeout(timer);
        img.removeEventListener("error", onError);
        resolve(true);
      };
      const onError = (): void => {
        if (timer !== null) clearTimeout(timer);
        img.removeEventListener("load", onLoad);
        resolve(false);
      };

      timer = setTimeout(() => {
        img.removeEventListener("load", onLoad);
        img.removeEventListener("error", onError);
        // Detach the source so a late response cannot resolve after the timeout.
        img.src = "";
        resolve(false);
      }, LOGO_PROBE_TIMEOUT_MS);

      img.addEventListener("load", onLoad, { once: true });
      img.addEventListener("error", onError, { once: true });
      img.src = url;
    });
    return ok ? url : null;
  } catch {
    return null;
  }
}

function resolveLogoUrl(symbol: string): Promise<string | null> {
  const url = getSymbolLogoUrl(symbol);
  return url === null ? Promise.resolve(null) : probeImageUrl(url);
}

export function hyperliquidSymbolLogoQueryOptions(symbol: string) {
  return {
    queryKey: queryKeys.asset.logo(symbol),
    queryFn: () => resolveLogoUrl(symbol),
    enabled: !!symbol,
    staleTime: 24 * 60 * 60 * 1000,
    gcTime: 24 * 60 * 60 * 1000,
    refetchOnWindowFocus: false,
    // The logo probe answers for a day; a reconnect adds nothing.
    refetchOnReconnect: false,
    retry: false,
  };
}

export function useHyperliquidSymbolLogo(symbol: string) {
  return useQuery(hyperliquidSymbolLogoQueryOptions(symbol));
}
