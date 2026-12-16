import { useCallback, useRef, useState } from "react";
import { Surface } from "@/components/surface/surface";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList } from "@/components/ui/tabs";
import {
  CONNECT_WALLET_KEYS,
  ConnectWalletMount,
  openConnectWallet,
  warmConnectDialog,
} from "@/components/connect-wallet-loader";
import { useOwnAddress } from "@/hooks/use-effective-address";
import { useAuthStore } from "@/stores/use-auth-store";
import { PositionManagementPanels, PositionTabTriggers } from "./position-management-panels";
import { PositionManagementModals } from "./position-management-modals";
import { SigningDisabledNotice, PositionManagementScrollEdge } from "./position-management-chrome";
import { BalanceTable } from "./balance-table";
import { usePositionManagementData } from "../hooks/use-position-management-data";
import { usePositionModalsState } from "../hooks/use-position-modals-state";
import { usePositionActions } from "../hooks/use-position-actions";
import { POSITION_PANEL_FILL_CLASS, POSITION_PANEL_FLOW_CLASS } from "./position-management-model";

const ROOT_CLASS = {
  fill: POSITION_PANEL_FILL_CLASS,
  flow: POSITION_PANEL_FLOW_CLASS,
};

const TABS_SURFACE = "flex flex-col gap-1";

const TABS_CLASS = {
  fill: `flex-1 min-h-0 ${TABS_SURFACE}`,
  flow: TABS_SURFACE,
};

const TABS_BODY_CLASS =
  "@container relative isolate flex min-h-0 flex-1 flex-col overflow-y-auto rounded-panel [&_.scroll-edge]:z-(--z-table-head) [&_[data-slot=table-container]]:[container-type:normal] [&_[data-slot=table-container]]:flex-none [&_[data-slot=table-container]]:overflow-visible";

/** No account on this route: one content-sized panel, no tab shell and no wallet queries. */
function PositionManagementEmpty({ variant }: { variant: "fill" | "flow" }) {
  const rootClass = variant === "fill" ? `h-full ${ROOT_CLASS.flow}` : ROOT_CLASS.flow;

  return (
    <Surface
      surfaceRole="card"
      radius="panel"
      className={`${rootClass} [&_thead]:hidden`}
      onPointerDown={warmConnectDialog}
      onTouchStart={warmConnectDialog}
    >
      <BalanceTable
        isChLoading={false}
        marginSummary={null}
        positions={[]}
        usdcTotalBalance={0}
        usdcAvailableBalance={0}
        totalUnrealizedPnl={0}
        effectiveAccountTotal={0}
        effectiveAvailableBalance={0}
      />
    </Surface>
  );
}

/** A connected wallet without a session: the position reads are auth-gated, so ask for sign-in. */
function PositionManagementSignIn({ variant }: { variant: "fill" | "flow" }) {
  return (
    <Surface surfaceRole="card" radius="panel" className={ROOT_CLASS[variant]}>
      <div className="flex flex-1 flex-col items-center justify-center gap-1 p-panel text-center">
        <h3 className="type-control font-medium text-muted-foreground">
          Sign in to view your positions
        </h3>
        <p className="type-body max-w-(--measure-form) text-muted-foreground">
          Sign in to see your balances, positions, and open orders.
        </p>
        <Button
          type="button"
          variant="outline"
          className="mt-2"
          onPointerDown={warmConnectDialog}
          onTouchStart={warmConnectDialog}
          onClick={() => {
            openConnectWallet(CONNECT_WALLET_KEYS.tradePositionManagement);
          }}
        >
          Sign In
        </Button>
      </div>
    </Surface>
  );
}

function PositionManagementConnected({
  readOnlyAddress,
  variant,
}: {
  readOnlyAddress: string | undefined;
  variant: "fill" | "flow";
}) {
  const {
    readOnly,
    signingDisabled,
    positions,
    isChLoading,
    isChError,
    retryPositions,
    tabCounts,
    openOrdersCount,
  } = usePositionManagementData(readOnlyAddress);

  const {
    handleCancelOrder,
    handleCancelAllConfirm: cancelAllConfirmed,
    handleCloseMarket,
    submitCloseLimit,
    isCancelPending,
    isPlacePending,
  } = usePositionActions({ signingDisabled });

  const [activeTab, setActiveTab] = useState("balances");
  const tabBodyRef = useRef<HTMLDivElement | null>(null);

  const handleTabChange = useCallback((value: string) => {
    tabBodyRef.current?.scrollTo({ top: 0 });
    setActiveTab(value);
  }, []);

  const {
    closeLimitPosition,
    setCloseLimitPosition,
    tpSlModalOrder,
    setTpSlModalOrder,
    cancelAllDialogOpen,
    setCancelAllDialogOpen,
    handleCloseLimitConfirm,
    handleCancelAllConfirm,
  } = usePositionModalsState({ submitCloseLimit, cancelAllConfirmed });

  return (
    <Surface surfaceRole="card" radius="panel" className={ROOT_CLASS[variant]}>
      <SigningDisabledNotice signingDisabled={signingDisabled} />
      <Tabs value={activeTab} onValueChange={handleTabChange} className={TABS_CLASS[variant]}>
        <TabsList variant="line" className="shrink-0 flex gap-1">
          <PositionTabTriggers counts={tabCounts} />
        </TabsList>

        <div ref={tabBodyRef} className={variant === "fill" ? TABS_BODY_CLASS : "contents"}>
          <PositionManagementScrollEdge variant={variant} />

          <PositionManagementPanels
            signingDisabled={signingDisabled}
            positions={positions}
            isChLoading={isChLoading}
            isChError={isChError}
            onRetry={() => {
              void retryPositions();
            }}
            readOnly={readOnly}
            readOnlyAddress={readOnlyAddress}
            onCloseMarket={handleCloseMarket}
            onCloseLimit={setCloseLimitPosition}
            onCancelOrder={handleCancelOrder}
            onViewTpSl={setTpSlModalOrder}
            onCancelAll={() => {
              setCancelAllDialogOpen(true);
            }}
            isCancelPending={isCancelPending}
          />
        </div>
      </Tabs>

      <PositionManagementModals
        tpSlOrder={tpSlModalOrder}
        onCloseTpSl={() => {
          setTpSlModalOrder(null);
        }}
        cancelAllOpen={cancelAllDialogOpen}
        onCancelAllOpenChange={setCancelAllDialogOpen}
        orderCount={openOrdersCount}
        onCancelAllConfirm={handleCancelAllConfirm}
        isCancelPending={isCancelPending}
        closeLimitPosition={closeLimitPosition}
        onCloseCloseLimit={() => {
          setCloseLimitPosition(null);
        }}
        onConfirmLimitClose={handleCloseLimitConfirm}
        isPlacePending={isPlacePending}
      />
    </Surface>
  );
}

function PositionManagementDesktop({
  readOnlyAddress,
  variant,
}: {
  readOnlyAddress?: string | undefined;
  variant: "fill" | "flow";
}) {
  const ownAddress = useOwnAddress();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  const panel =
    readOnlyAddress === undefined && ownAddress === undefined ? (
      <PositionManagementEmpty variant={variant} />
    ) : readOnlyAddress === undefined && !isAuthenticated ? (
      <PositionManagementSignIn variant={variant} />
    ) : (
      <PositionManagementConnected readOnlyAddress={readOnlyAddress} variant={variant} />
    );

  return (
    <>
      {panel}
      <ConnectWalletMount mountKey={CONNECT_WALLET_KEYS.tradePositionManagement} />
    </>
  );
}

/** The mobile host composes `MobilePositionsPanel` itself, so this shared shell is desktop-only. */
export function PositionManagement({
  readOnlyAddress,
  variant = "fill",
}: {
  readOnlyAddress?: string | undefined;
  variant?: "fill" | "flow";
}) {
  return <PositionManagementDesktop readOnlyAddress={readOnlyAddress} variant={variant} />;
}
