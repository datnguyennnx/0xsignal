import { useNavigate, useParams } from "react-router";
import { Button } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import {
  ConnectWalletMount,
  CONNECT_WALLET_KEYS,
  openConnectWallet,
  warmConnectDialog,
} from "@/components/connect-wallet-loader";
import { HeaderUtilityActions } from "@/components/header-utility-actions";
import { useWalletAvailable, useWalletConnection } from "@/components/wallet-provider";
import { isValidAddress, truncateAddress } from "@/core/utils/address";
import { accountBanner, headerActions } from "@/lib/shell-slots";
import { useAuthStore } from "@/stores/use-auth-store";

const ACTION_CLASS =
  "h-(--header-control-h) min-w-(--header-cta-w) rounded-(--header-r-inner) px-3 text-[0.75rem]!";

const openNavConnectWallet = (): void => {
  openConnectWallet(CONNECT_WALLET_KEYS.nav);
};

interface AccountMenuItem {
  label: string;
  onSelect: () => void;
  onWarm?: () => void;
}

function AccountMenu({ label, items }: { label: string; items: AccountMenuItem[] }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" className={ACTION_CLASS} />}>
        {label}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {items.map((item) => (
          <DropdownMenuItem
            key={item.label}
            onClick={item.onSelect}
            onPointerDown={item.onWarm}
            onTouchStart={item.onWarm}
            className="flex cursor-pointer items-center gap-inline px-2 py-1 type-label font-medium text-muted-foreground hover:bg-(--control-hover-bg) hover:text-foreground motion-control"
          >
            {item.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

interface ConnectWalletActionProps {
  onConnect: () => void;
  onWarm: () => void;
}

export function ConnectWalletAction({ onConnect, onWarm }: ConnectWalletActionProps) {
  return (
    <Button
      variant="accent"
      className={ACTION_CLASS}
      onPointerDown={onWarm}
      onTouchStart={onWarm}
      onClick={onConnect}
    >
      Connect Wallet
    </Button>
  );
}

export function NavConnectWalletAction() {
  return <ConnectWalletAction onConnect={openNavConnectWallet} onWarm={warmConnectDialog} />;
}

function WalletNav({ onConnect, onWarm }: ConnectWalletActionProps) {
  const { address, isConnected, disconnect } = useWalletConnection();
  const { address: routeAddress } = useParams<{ address: string }>();
  const navigate = useNavigate();
  const viewedAddress =
    routeAddress !== undefined && isValidAddress(routeAddress) ? routeAddress : undefined;
  const banner = accountBanner();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const signOut = useAuthStore((state) => state.signOut);

  const signOutItem: AccountMenuItem[] = isAuthenticated
    ? [
        {
          label: "Sign out",
          onSelect: () => {
            void signOut();
          },
        },
      ]
    : [];

  if (banner !== undefined && viewedAddress !== undefined) {
    return (
      <AccountMenu
        label={banner.label(viewedAddress)}
        items={[
          {
            label: banner.actionLabel,
            onSelect: () => {
              void navigate(banner.actionPath);
            },
          },
          ...signOutItem,
        ]}
      />
    );
  }

  if (isConnected && address !== undefined) {
    return (
      <AccountMenu
        label={truncateAddress(address)}
        items={[
          {
            label: "Disconnect",
            onSelect: () => {
              disconnect();
            },
          },
          ...signOutItem,
        ]}
      />
    );
  }

  if (isAuthenticated) {
    return (
      <AccountMenu
        label="Account"
        items={[
          {
            label: "Connect Wallet",
            onSelect: onConnect,
            onWarm,
          },
          ...signOutItem,
        ]}
      />
    );
  }

  return <ConnectWalletAction onConnect={onConnect} onWarm={onWarm} />;
}

export function UserNav() {
  const available = useWalletAvailable();
  const actions = headerActions();

  return (
    <TooltipProvider>
      {actions.map((action) => (
        <action.render key={action.id} />
      ))}

      <HeaderUtilityActions />

      {available && (
        <div data-header-cta className="flex items-center justify-end max-sm:hidden">
          <WalletNav onConnect={openNavConnectWallet} onWarm={warmConnectDialog} />
        </div>
      )}

      {available && <ConnectWalletMount mountKey={CONNECT_WALLET_KEYS.nav} />}
    </TooltipProvider>
  );
}
