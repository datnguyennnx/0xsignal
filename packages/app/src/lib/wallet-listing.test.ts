/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import { fetchWalletStatus, walletStatusFromWallets } from "./wallet-listing";

function wallet(verified: boolean) {
  return {
    id: "wallet-1",
    walletAddress: "0xabc",
    label: "Primary",
    isPrimary: true,
    verified,
  };
}

describe("wallet list merge", () => {
  test("a linked wallet is reported even when verified", () => {
    expect(walletStatusFromWallets([wallet(true)])).toEqual({
      hasLinkedWallet: true,
      hasUnverifiedWallet: false,
    });
  });

  test("any unverified wallet raises the unverified flag", () => {
    expect(walletStatusFromWallets([wallet(true), wallet(false)])).toEqual({
      hasLinkedWallet: true,
      hasUnverifiedWallet: true,
    });
  });

  test("a fetched listing merges through the same rules", async () => {
    const status = await fetchWalletStatus(() => Promise.resolve([wallet(false)]));

    expect(status).toEqual({ hasLinkedWallet: true, hasUnverifiedWallet: true });
  });
});
