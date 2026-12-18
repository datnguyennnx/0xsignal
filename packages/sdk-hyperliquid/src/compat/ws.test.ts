import { describe, expect, test } from "bun:test";
import { CHANNEL_OF, decodeData, subscribeFrame, unsubscribeFrame } from "../ws/channels";
import type { Subscription } from "../ws/types";

describe("websocket channel map", () => {
  test("userEvents maps to the user wire channel", () => {
    expect(CHANNEL_OF.userEvents).toBe("user");
  });
});

describe("websocket frame shapes", () => {
  const subscription: Subscription = { type: "l2Book", coin: "BTC" };

  test("subscribeFrame wraps the subscription under method subscribe", () => {
    expect(subscribeFrame(subscription)).toEqual({
      method: "subscribe",
      subscription,
    });
  });

  test("unsubscribeFrame wraps the subscription under method unsubscribe", () => {
    expect(unsubscribeFrame(subscription)).toEqual({
      method: "unsubscribe",
      subscription,
    });
  });
});

describe("websocket data decoding", () => {
  test("a normal channel passes its data through unchanged", () => {
    const data = { coin: "BTC", levels: [[], []], time: 1 };
    expect(decodeData(CHANNEL_OF.l2Book, data)).toBe(data);
  });
});
