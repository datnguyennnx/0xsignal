import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useWalletConnection } from "@/components/wallet-provider";
import { toast } from "sonner";
import type { UpdateLeverageRequest } from "@/services/api";
import {
  cancelAndInvalidateUserQueries,
  adjustLeverageUserQueryKeys,
} from "./user-query-invalidation";
import { handleUnauthenticated } from "./handle-unauthenticated";
import { UnauthenticatedError } from "@/lib/api-base";
import { CONNECT_WALLET_KEYS } from "@/stores/use-app-store";

interface UseAdjustLeverageMutationParams {
  symbol: string;
  assetIndex: number;
  isCross: boolean;
  leverage: number;
  onConfirm?: ((newLeverage: number) => void) | undefined;
  onOpenChange: (open: boolean) => void;
}

export function useAdjustLeverageMutation({
  symbol,
  assetIndex,
  isCross,
  leverage,
  onConfirm,
  onOpenChange,
}: UseAdjustLeverageMutationParams) {
  const queryClient = useQueryClient();
  const { address, chainId } = useWalletConnection();

  const mutation = useMutation({
    mutationFn: async (params: UpdateLeverageRequest) => {
      if (address === undefined) {
        throw new UnauthenticatedError("Connect a wallet to update leverage");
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
        void cancelAndInvalidateUserQueries(queryClient, adjustLeverageUserQueryKeys(address));
      }
      onConfirm?.(leverage);
      onOpenChange(false);
    },
    onError: (err) => {
      if (handleUnauthenticated(err, CONNECT_WALLET_KEYS.tradeAdjustLeverage)) return;
      console.error(`Failed to update leverage for ${symbol}`, err);
      toast.error("Unable to update leverage. Try again.");
    },
  });

  const confirm = () => {
    mutation.mutate({ symbol, isCross, leverage });
  };

  return {
    isPending: mutation.isPending,
    confirm,
  };
}
