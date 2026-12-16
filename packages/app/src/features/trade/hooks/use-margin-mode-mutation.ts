import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useWalletConnection } from "@/components/wallet-provider";
import { toast } from "sonner";
import type { UpdateLeverageRequest } from "@/services/api";
import { cancelAndInvalidateUserQueries, marginModeUserQueryKeys } from "./user-query-invalidation";
import { handleUnauthenticated } from "./handle-unauthenticated";
import { UnauthenticatedError } from "@/lib/api-base";
import { CONNECT_WALLET_KEYS } from "@/stores/use-app-store";

interface UseMarginModeMutationParams {
  symbol: string;
  assetIndex: number;
  leverage: number;
  mode: "cross" | "isolated";
  onConfirm?: ((newMode: "cross" | "isolated") => void) | undefined;
  onOpenChange: (open: boolean) => void;
}

export function useMarginModeMutation({
  symbol,
  assetIndex,
  leverage,
  mode,
  onConfirm,
  onOpenChange,
}: UseMarginModeMutationParams) {
  const queryClient = useQueryClient();
  const { address, chainId } = useWalletConnection();

  const mutation = useMutation({
    mutationFn: async (params: UpdateLeverageRequest) => {
      if (address === undefined) {
        throw new UnauthenticatedError("Connect a wallet to update margin mode");
      }
      const { submitUpdateLeverage } = await import("@/services/exchange");
      return submitUpdateLeverage(params, {
        address,
        chainId,
        provider: window.ethereum,
        confirm: () => true,
        assetIndex,
      });
    },
    onSuccess: () => {
      if (address !== undefined) {
        void cancelAndInvalidateUserQueries(queryClient, marginModeUserQueryKeys(address));
      }
      onConfirm?.(mode);
      onOpenChange(false);
    },
    onError: (err) => {
      if (handleUnauthenticated(err, CONNECT_WALLET_KEYS.tradeMarginMode)) return;
      console.error(`Failed to update margin mode for ${symbol}`, err);
      toast.error("Unable to update margin mode. Try again.");
    },
  });

  const confirm = () => {
    mutation.mutate({ symbol, isCross: mode === "cross", leverage });
  };

  return {
    isPending: mutation.isPending,
    confirm,
  };
}
