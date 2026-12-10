import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { useConnection } from "wagmi";
import {
  Dialog,
  DialogBody,
  DialogCloseButton,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTitleRow,
} from "@/components/ui/dialog";
import { ConnectWalletAddressForm } from "@/components/connect-wallet-address-form";
import { ConnectWalletExplainer } from "@/components/connect-wallet-explainer";
import {
  ConnectWalletStatus,
  ConnectedWalletDetail,
  WalletIntro,
  WalletLinkSummary,
} from "@/components/connect-wallet-status";
import {
  AccountIdentity,
  SocialDetail,
  SocialOptionRow,
  WalletLinkNotice,
  type AuthPanelState,
  useSignInPanel,
} from "@/components/login-providers";
import {
  WalletOptionRow,
  walletIdForConnector,
  type ConnectStatus,
  type WalletId,
} from "@/components/wallet-connect-options";
import { WalletProvider } from "@/components/wallet-provider";
import { usePendingWalletLink, useWalletConnect } from "@/components/use-wallet-connect";

interface ConnectWalletDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type Selection =
  | { readonly kind: "wallet"; readonly wallet: WalletId }
  | { readonly kind: "social"; readonly provider: AuthProvider };

const WALLETS: readonly WalletId[] = ["metamask", "coinbase"];
const SOCIAL_PROVIDERS = ["google", "github"] as const;

type AuthProvider = (typeof SOCIAL_PROVIDERS)[number];

function selectionKey(selection: Selection): string {
  return selection.kind === "wallet"
    ? `wallet:${selection.wallet}`
    : `social:${selection.provider}`;
}

function selectedKeyOf(selection: Selection | null): string | null {
  return selection === null ? null : selectionKey(selection);
}

function connectOptions(isAuthenticated: boolean): readonly Selection[] {
  const wallets = WALLETS.map((wallet) => ({ kind: "wallet" as const, wallet }));
  if (isAuthenticated) return wallets;
  return [
    ...wallets,
    ...SOCIAL_PROVIDERS.map((provider) => ({ kind: "social" as const, provider })),
  ];
}

function isWalletSelection(
  selection: Selection,
): selection is Extract<Selection, { kind: "wallet" }> {
  return selection.kind === "wallet";
}

function isSocialSelection(
  selection: Selection,
): selection is Extract<Selection, { kind: "social" }> {
  return selection.kind === "social";
}

function optionForKey(key: string, active: number, length: number): number | null {
  if (length === 0) return null;
  if (key === "ArrowDown") return (active + 1) % length;
  if (key === "ArrowUp") return (active - 1 + length) % length;
  if (key === "Home") return 0;
  if (key === "End") return length - 1;
  return null;
}

function connectedWalletId(
  isConnected: boolean,
  connector: { readonly id?: string; readonly name?: string } | undefined,
): WalletId | null {
  if (!isConnected || connector === undefined) return null;
  return walletIdForConnector(connector);
}

export function ConnectWalletDialog(props: ConnectWalletDialogProps) {
  return (
    <WalletProvider>
      <ConnectWalletDialogContent {...props} />
    </WalletProvider>
  );
}

function ConnectWalletDialogContent({ open, onOpenChange }: ConnectWalletDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent layout="split" className="gap-(--panel-pad)" showCloseButton={false}>
        <DialogHeader>
          <DialogTitleRow>
            <DialogTitle className="text-balance">Connect Wallet</DialogTitle>
            <DialogCloseButton />
          </DialogTitleRow>
          <DialogDescription>
            Connect a wallet to trade, or sign in to keep your data.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <ConnectWalletDialogPanels open={open} onOpenChange={onOpenChange} />
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

interface ConnectWalletDialogPanelsProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function ConnectWalletDialogPanels({ open, onOpenChange }: ConnectWalletDialogPanelsProps) {
  const {
    isAuthenticated,
    state: authState,
    start: startAuth,
    cancel: cancelAuth,
  } = useSignInPanel();
  const pendingAddress = usePendingWalletLink();
  const [connectStatus, setConnectStatus] = useState<ConnectStatus>({ kind: "idle" });
  const { connect, isPending } = useWalletConnect(setConnectStatus);
  const { isConnected, address, connector } = useConnection();
  const [selected, setSelected] = useState<Selection | null>(null);
  const wasConnectedRef = useRef(isConnected);
  const [announcement, setAnnouncement] = useState("");
  const wasAuthenticatedRef = useRef(isAuthenticated);

  const authPending = authState.kind === "opening" || authState.kind === "verifying";
  const busy =
    authPending || !isAuthenticated || pendingAddress !== null || connectStatus.kind !== "idle";
  const connectedWallet = connectedWalletId(isConnected, connector);

  useEffect(() => {
    if (open && !busy && isConnected && !wasConnectedRef.current) {
      onOpenChange(false);
    }
    wasConnectedRef.current = isConnected;
  }, [busy, isConnected, open, onOpenChange]);

  useEffect(() => {
    if (isAuthenticated === wasAuthenticatedRef.current) return;
    wasAuthenticatedRef.current = isAuthenticated;
    setAnnouncement(isAuthenticated ? "Signed in." : "Signed out.");
  }, [isAuthenticated]);

  const selectWallet = (wallet: WalletId): void => {
    setSelected({ kind: "wallet", wallet });
    connect(wallet);
  };

  const selectSocial = (provider: AuthProvider): void => {
    setSelected({ kind: "social", provider });
    startAuth(provider);
  };

  const retryWallet = (): void => {
    if (selected?.kind === "wallet") connect(selected.wallet);
  };

  const retrySocial = (): void => {
    if (selected?.kind === "social") startAuth(selected.provider);
  };

  const handleAddressNavigate = (): void => {
    onOpenChange(false);
  };

  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-stack @min-[36rem]:grid-cols-[minmax(0,4fr)_1px_minmax(0,6fr)]">
        <ConnectOptionsColumn
          isAuthenticated={isAuthenticated}
          authPending={authPending}
          walletPending={isPending}
          selected={selected}
          onSelectWallet={selectWallet}
          onSelectSocial={selectSocial}
          pendingAddress={pendingAddress}
          onAddressNavigate={handleAddressNavigate}
          connectedAddress={address}
          connectedWallet={connectedWallet}
        />
        <div
          aria-hidden="true"
          className="h-px w-full shrink-0 bg-linear-to-r from-transparent via-foreground/10 to-transparent @min-[36rem]:h-auto @min-[36rem]:w-px @min-[36rem]:bg-linear-to-b"
        />
        <div className="flex min-w-0 flex-col">
          <section
            aria-label="Selection details"
            aria-live="polite"
            aria-atomic="true"
            className="flex min-h-0 flex-1 flex-col"
          >
            <SelectionDetail
              selected={selected}
              connectStatus={connectStatus}
              connectedWallet={connectedWallet}
              isConnected={isConnected}
              address={address}
              authState={authState}
              isAuthenticated={isAuthenticated}
              onWalletRetry={retryWallet}
              onSocialRetry={retrySocial}
              onSocialCancel={cancelAuth}
            />
          </section>
        </div>
      </div>
      <p aria-live="polite" aria-atomic="true" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}

interface ConnectOptionsColumnProps {
  readonly isAuthenticated: boolean;
  readonly authPending: boolean;
  readonly walletPending: boolean;
  readonly selected: Selection | null;
  readonly onSelectWallet: (wallet: WalletId) => void;
  readonly onSelectSocial: (provider: AuthProvider) => void;
  readonly pendingAddress: string | null;
  readonly onAddressNavigate: () => void;
  readonly connectedAddress: string | undefined;
  readonly connectedWallet: WalletId | null;
}

function ConnectOptionsColumn({
  isAuthenticated,
  authPending,
  walletPending,
  selected,
  onSelectWallet,
  onSelectSocial,
  pendingAddress,
  onAddressNavigate,
  connectedAddress,
  connectedWallet,
}: ConnectOptionsColumnProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const options = connectOptions(isAuthenticated);
  const walletOptions = options.filter((selection) => isWalletSelection(selection));
  const socialOptions = options.filter((selection) => isSocialSelection(selection));
  const activeOption = Math.min(activeIndex, options.length - 1);
  const selectedKey = selectedKeyOf(selected);

  const focusOption = (index: number): void => {
    const next = Math.max(0, Math.min(index, options.length - 1));
    setActiveIndex(next);
    optionRefs.current[next]?.focus();
  };

  const handleListKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const next = optionForKey(event.key, activeOption, options.length);
    if (next === null) return;
    event.preventDefault();
    focusOption(next);
  };

  const addressStaggerStyle: CSSProperties & Record<`--${string}`, string> = {
    "--i": String(options.length),
  };

  return (
    <div className="flex min-w-0 flex-col gap-stack">
      <div
        role="tablist"
        aria-label="Connect options"
        tabIndex={-1}
        className="flex flex-col gap-stack"
        onKeyDown={handleListKeyDown}
      >
        <div className="flex flex-col gap-(--control-gap)">
          <p className="type-label text-muted-foreground">Popular</p>
          <div className="flex flex-col gap-1">
            {walletOptions.map((selection, index) => (
              <WalletOptionRow
                key={selectionKey(selection)}
                index={index}
                wallet={selection.wallet}
                selected={selectedKey === selectionKey(selection)}
                disabled={walletPending}
                tabIndex={index === activeOption ? 0 : -1}
                buttonRef={(node) => {
                  optionRefs.current[index] = node;
                }}
                onFocus={() => {
                  setActiveIndex(index);
                }}
                onSelect={() => {
                  onSelectWallet(selection.wallet);
                }}
              />
            ))}
            {connectedAddress !== undefined && (
              <div className="px-(--control-px)">
                <WalletLinkSummary
                  address={connectedAddress}
                  wallet={connectedWallet ?? undefined}
                />
              </div>
            )}
          </div>
        </div>
        {!isAuthenticated && (
          <div className="flex flex-col gap-(--control-gap)">
            <p className="type-label text-muted-foreground">Social</p>
            <div className="flex flex-col gap-1">
              {socialOptions.map((selection, index) => {
                const flatIndex = walletOptions.length + index;
                return (
                  <SocialOptionRow
                    key={selectionKey(selection)}
                    index={flatIndex}
                    provider={selection.provider}
                    selected={selectedKey === selectionKey(selection)}
                    disabled={authPending}
                    tabIndex={flatIndex === activeOption ? 0 : -1}
                    buttonRef={(node) => {
                      optionRefs.current[flatIndex] = node;
                    }}
                    onFocus={() => {
                      setActiveIndex(flatIndex);
                    }}
                    onSelect={() => {
                      onSelectSocial(selection.provider);
                    }}
                  />
                );
              })}
            </div>
          </div>
        )}
      </div>
      {isAuthenticated && <AccountIdentity />}
      {pendingAddress !== null && !isAuthenticated && (
        <WalletLinkNotice busy={authPending} onSelect={onSelectSocial} />
      )}
      <fieldset
        style={addressStaggerStyle}
        className="state-enter connect-option-enter flex flex-col gap-(--control-gap) border-0 p-0"
      >
        <legend className="type-label text-muted-foreground">Address</legend>
        <ConnectWalletAddressForm onNavigate={onAddressNavigate} />
      </fieldset>
    </div>
  );
}

interface SelectionDetailProps {
  readonly selected: Selection | null;
  readonly connectStatus: ConnectStatus;
  readonly connectedWallet: WalletId | null;
  readonly isConnected: boolean;
  readonly address: string | undefined;
  readonly authState: AuthPanelState;
  readonly isAuthenticated: boolean;
  readonly onWalletRetry: () => void;
  readonly onSocialRetry: () => void;
  readonly onSocialCancel: () => void;
}

function SelectionDetail({
  selected,
  connectStatus,
  connectedWallet,
  isConnected,
  address,
  authState,
  isAuthenticated,
  onWalletRetry,
  onSocialRetry,
  onSocialCancel,
}: SelectionDetailProps) {
  if (selected === null) return <ConnectWalletExplainer />;

  if (selected.kind === "social") {
    return (
      <SocialDetail
        provider={selected.provider}
        state={authState}
        isAuthenticated={isAuthenticated}
        onRetry={onSocialRetry}
        onCancel={onSocialCancel}
      />
    );
  }

  if (connectStatus.kind !== "idle" && connectStatus.wallet === selected.wallet) {
    return <ConnectWalletStatus status={connectStatus} onRetry={onWalletRetry} />;
  }

  if (isConnected && address !== undefined && connectedWallet === selected.wallet) {
    return <ConnectedWalletDetail wallet={selected.wallet} address={address} />;
  }

  return <WalletIntro wallet={selected.wallet} onConnect={onWalletRetry} />;
}
