import { isValidAddress } from "@/core/utils/address";

export interface AccountView {
  ownAddress: string | undefined;
  viewedAddress: string | undefined;
  signingDisabled: boolean;
}

export function selectAccountView({
  routeAddress,
  connectionAddress,
}: {
  routeAddress: string | undefined;
  connectionAddress: string | undefined;
}): AccountView {
  const viewedAddress =
    routeAddress !== undefined && isValidAddress(routeAddress) ? routeAddress : undefined;
  return {
    ownAddress: connectionAddress,
    viewedAddress,
    signingDisabled: viewedAddress !== undefined,
  };
}
