import { describe, expect, test } from "bun:test";
import { L1_ENCODERS, USER_SIGNED } from "../exchange/actions/index";

const l1Names = Object.keys(L1_ENCODERS);

describe("action registry surface", () => {
  test("no action name appears in both registries", () => {
    const overlap = l1Names.filter((name) =>
      Object.prototype.hasOwnProperty.call(USER_SIGNED, name),
    );
    expect(overlap).toEqual([]);
  });
});
