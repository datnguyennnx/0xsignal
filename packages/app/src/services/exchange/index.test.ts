/// <reference types="bun-types" />
import { afterAll, beforeEach, describe, expect, jest, mock, spyOn, test } from "bun:test";
import type {
  OrderIntentRequest,
  OrderIntentResponse,
  OrderIntentResultRequest,
  OrderIntentResultResponse,
  PlaceOrderEntry,
  PlaceOrderRequest,
} from "@0xsignal/shared";
import type { EIP1193Provider } from "viem";
import { asL1Action, cast, encodeL1Action, l1ActionHashHex } from "@0xsignal/sdk-hyperliquid";
import { encodeOrder, type OrderAction } from "@0xsignal/sdk-hyperliquid/exchange";
import * as apiExchangeModule from "@/services/api/exchange";
import * as clientModule from "./client";
import { computeIntentHash } from "./intent";
import * as nonceModule from "./nonce-issuer";
import { WrongChainError } from "./typed-data-guard";

interface ReportedResult {
  readonly intentId: string;
  readonly result: OrderIntentResultRequest;
}

type ExchangeResponse = unknown;

let exchangeResponse: ExchangeResponse;
let signCalls = 0;
let signThrough = false;
let submittedAction: Record<string, unknown> | undefined;
let nonceCalls = 0;
let issueNonceResult: () => Promise<number> = () => Promise.resolve(Date.now());
let previewCalls = 0;
let previewFailure: Error | null = null;
let previewDigestPatch: ((digest: `0x${string}`) => `0x${string}`) | null = null;
const reports: ReportedResult[] = [];

spyOn(nonceModule, "createBrowserNonceIssuer").mockImplementation(() => () => {
  nonceCalls += 1;
  return issueNonceResult();
});

spyOn(clientModule, "signGuardedAction").mockImplementation(
  async <T>(action: Record<string, unknown>, sign: () => Promise<T>): Promise<T> => {
    signCalls += 1;
    submittedAction = action;
    return signThrough ? sign() : (exchangeResponse as T);
  },
);

const actualPreview = clientModule.preview;

spyOn(clientModule, "preview").mockImplementation((action, options) => {
  previewCalls += 1;
  if (previewFailure !== null) throw previewFailure;
  const { envelope } = actualPreview(action, options);
  const digest =
    previewDigestPatch === null ? envelope.digest : previewDigestPatch(envelope.digest);
  return { envelope: { ...envelope, digest } };
});

spyOn(apiExchangeModule, "requestOrderIntent").mockImplementation(
  async (input: OrderIntentRequest): Promise<OrderIntentResponse> => ({
    intentId: "intent-1",
    intentHash: await computeIntentHash(input),
    validated: {
      assetIndex: 3,
      symbol: "BTC",
      sizeDecimals: 5,
      priceDecimals: 1,
      notionalUsd: 500,
    },
  }),
);

spyOn(apiExchangeModule, "reportOrderIntentResult").mockImplementation(
  (intentId: string, result: OrderIntentResultRequest): Promise<OrderIntentResultResponse> => {
    reports.push({ intentId, result });
    return Promise.resolve({ intentId, status: "submitted", txHash: null, error: null });
  },
);

const exchangeSpecifier = "./index?isolated";
const {
  ExchangeRejectionError,
  submitCancelOrders,
  submitPlaceOrder,
  submitUpdateLeverage,
  toHlTif,
} = (await import(exchangeSpecifier)) as typeof import("./index");

const entry: PlaceOrderEntry = {
  symbol: "BTC",
  side: "buy",
  quantity: "0.01",
  price: "50000",
  reduceOnly: false,
  orderType: { kind: "limit", timeInForce: "GTC" },
};

const request: PlaceOrderRequest = { orders: [entry] };

const ctx = {
  address: `0x${"11".repeat(20)}` as `0x${string}`,
  chainId: 42161,
  provider: { request: () => Promise.resolve(null) } as unknown as EIP1193Provider,
  confirm: () => true,
};

const rejectionOf = async (run: () => Promise<unknown>): Promise<Error | null> => {
  try {
    await run();
    return null;
  } catch (error) {
    return error instanceof Error ? error : new Error("non-error rejection");
  }
};

beforeEach(() => {
  jest.useRealTimers();
  signCalls = 0;
  signThrough = false;
  submittedAction = undefined;
  nonceCalls = 0;
  issueNonceResult = () => Promise.resolve(Date.now());
  previewCalls = 0;
  previewFailure = null;
  previewDigestPatch = null;
  reports.length = 0;
  if (typeof localStorage !== "undefined") localStorage.clear();
});

afterAll(() => {
  mock.restore();
});

describe("submitPlaceOrder exchange rejection", () => {
  test("an ok response whose statuses carry an error rejects and sends no txHash", async () => {
    exchangeResponse = {
      status: "ok",
      response: {
        type: "order",
        data: { statuses: [{ error: "Insufficient margin to place order." }] },
      },
    };

    const rejection = await rejectionOf(() => submitPlaceOrder(request, ctx));

    expect(rejection).toBeInstanceOf(ExchangeRejectionError);
    const rejectionError =
      rejection instanceof ExchangeRejectionError ? rejection : new ExchangeRejectionError([]);
    expect(rejectionError.messages).toEqual(["Insufficient margin to place order."]);
    expect(reports).toHaveLength(1);
    expect(reports[0]?.result).toEqual({ error: "Insufficient margin to place order." });
  });

  test("a genuinely accepted order reports the connection id as txHash", async () => {
    exchangeResponse = {
      status: "ok",
      response: { type: "order", data: { statuses: [{ resting: { oid: 1 } }] } },
    };

    expect(await rejectionOf(() => submitPlaceOrder(request, ctx))).toBeNull();
    expect(reports).toHaveLength(1);
    expect(reports[0]?.result).toMatchObject({
      txHash: expect.stringMatching(/^0x[0-9a-f]{64}$/),
    });
  });
});

describe("confirmation binding", () => {
  test("the connection id shown for confirmation equals the submitted action's connection id", async () => {
    const now = 1_700_000_000_000;
    const nowSpy = spyOn(Date, "now").mockReturnValue(now);
    exchangeResponse = {
      status: "ok",
      response: { type: "order", data: { statuses: [{ resting: { oid: 1 } }] } },
    };
    let confirmed: string | undefined;
    const captureCtx = {
      ...ctx,
      confirm: (message: string) => {
        confirmed = /connectionId: (0x[0-9a-f]{64})/.exec(message)?.[1];
        return true;
      },
    };
    try {
      expect(await rejectionOf(() => submitPlaceOrder(request, captureCtx))).toBeNull();
      expect(submittedAction).toBeDefined();
      const action = cast<OrderAction>(submittedAction, "submitted action");
      const expected = l1ActionHashHex({
        action: encodeL1Action(asL1Action(encodeOrder(action))),
        nonce: BigInt(now),
      });
      expect(confirmed).toBe(expected);
    } finally {
      nowSpy.mockRestore();
    }
  });
});

describe("signAndSubmit step gates", () => {
  test("an invalid chain or a missing provider is refused before build, nonce, preview or sign", async () => {
    exchangeResponse = { status: "ok", response: { type: "default" } };
    const leverage = { symbol: "BTC", isCross: true, leverage: 3 };
    const leverageCtx = { ...ctx, assetIndex: 1 };

    const offChain = await rejectionOf(() =>
      submitUpdateLeverage(leverage, { ...leverageCtx, chainId: 1 }),
    );
    expect(offChain).toBeInstanceOf(WrongChainError);
    expect(offChain?.message).toBe("Switch your wallet to Arbitrum One (42161); it is on chain 1.");

    const noWallet = await rejectionOf(() =>
      submitUpdateLeverage(leverage, { ...leverageCtx, provider: undefined }),
    );
    expect(noWallet?.message).toBe("Connect a browser wallet to sign Hyperliquid actions.");

    expect(nonceCalls).toBe(0);
    expect(previewCalls).toBe(0);
    expect(signCalls).toBe(0);
  });

  test("a nonce failure rejects once before preview and signing", async () => {
    exchangeResponse = { status: "ok", response: { type: "default" } };
    issueNonceResult = () => Promise.reject(new Error("nonce issuance failed"));

    const rejection = await rejectionOf(() => submitPlaceOrder(request, ctx));

    expect(rejection?.message).toBe("nonce issuance failed");
    expect(nonceCalls).toBe(1);
    expect(previewCalls).toBe(0);
    expect(signCalls).toBe(0);
    expect(reports).toHaveLength(1);
    expect(reports[0]?.result).toEqual({ error: "nonce issuance failed" });
  });

  test("a preview failure rejects before confirmation and signing", async () => {
    exchangeResponse = { status: "ok", response: { type: "default" } };
    previewFailure = new Error("preview encoding failed");
    let confirmCalls = 0;

    const rejection = await rejectionOf(() =>
      submitPlaceOrder(request, {
        ...ctx,
        confirm: () => {
          confirmCalls += 1;
          return true;
        },
      }),
    );

    expect(rejection).toBe(previewFailure);
    expect(nonceCalls).toBe(1);
    expect(confirmCalls).toBe(0);
    expect(signCalls).toBe(0);
  });

  test("a signed envelope whose digest differs from the previewed digest is refused", async () => {
    exchangeResponse = { status: "ok", response: { type: "default" } };
    signThrough = true;
    previewDigestPatch = (digest) => `0x${digest[2] === "0" ? "1" : "0"}${digest.slice(3)}`;
    const noSignProvider = {
      request: () => Promise.reject(new Error("signing should not be reached")),
    } as unknown as EIP1193Provider;

    const rejection = await rejectionOf(() =>
      submitPlaceOrder(request, { ...ctx, provider: noSignProvider }),
    );

    expect(rejection?.message).toBe(
      "Refusing to submit: the wallet returned a different envelope than the one shown for confirmation.",
    );
    expect(nonceCalls).toBe(1);
  });

  test("a wallet signature rejection rejects before acceptance and settlement", async () => {
    exchangeResponse = { status: "ok", response: { type: "default" } };
    signThrough = true;
    const rejectingProvider = {
      request: ({ method }: { readonly method: string }) =>
        method === "eth_chainId"
          ? Promise.resolve("0xa4b1")
          : Promise.reject(Object.assign(new Error("User rejected the request."), { code: 4001 })),
    } as unknown as EIP1193Provider;

    const rejection = await rejectionOf(() =>
      submitPlaceOrder(request, { ...ctx, provider: rejectingProvider }),
    );

    const rejectionMessage = rejection?.message ?? "";
    expect(rejectionMessage).toContain("User rejected the request.");
    expect(nonceCalls).toBe(1);
    expect(reports).toHaveLength(1);
    expect(reports[0]?.result).toEqual({ error: rejectionMessage });
  });

  test("an exchange rejection after signing rejects instead of settling", async () => {
    exchangeResponse = {
      status: "ok",
      response: { type: "cancel", data: { statuses: [{ error: "Order was already canceled." }] } },
    };

    const rejection = await rejectionOf(() =>
      submitCancelOrders(
        { cancels: [{ symbol: "BTC", orderId: 42 }] },
        { ...ctx, assetIndex: () => 3 },
      ),
    );

    expect(rejection).toBeInstanceOf(ExchangeRejectionError);
    const rejectionError =
      rejection instanceof ExchangeRejectionError ? rejection : new ExchangeRejectionError([]);
    expect(rejectionError.messages).toEqual(["Order was already canceled."]);
    expect(signCalls).toBe(1);
  });
});

describe("FOK mirrors the API rule", () => {
  test("rejects FOK instead of silently downgrading it", () => {
    expect(() => toHlTif("FOK")).toThrow(/FOK is not supported by Hyperliquid/);
  });

  test("keeps the supported time-in-force mappings", () => {
    expect(toHlTif("GTC")).toBe("Gtc");
    expect(toHlTif("IOC")).toBe("Ioc");
    expect(toHlTif("Alo")).toBe("Alo");
    expect(toHlTif("FrontendMarket")).toBe("Ioc");
  });

  test("a FOK order is refused before anything is signed", async () => {
    const fokRequest: PlaceOrderRequest = {
      orders: [{ ...entry, orderType: { kind: "limit", timeInForce: "FOK" } }],
    };

    const rejection = await rejectionOf(() => submitPlaceOrder(fokRequest, ctx));

    expect(rejection).not.toBeNull();
    expect(signCalls).toBe(0);
  });
});
