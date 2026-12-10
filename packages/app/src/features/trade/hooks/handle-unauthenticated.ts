import { UnauthenticatedError } from "@/lib/api-base";
import { useAppStore, type ConnectWalletKey } from "@/stores/use-app-store";

export function handleUnauthenticated(err: unknown, context: ConnectWalletKey): boolean {
  if (!(err instanceof UnauthenticatedError)) return false;
  useAppStore.getState().openConnectWallet(context);
  return true;
}
