/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { renderMarkup } from "../../../test/render";

import { Google } from "./brands";

describe("brand icons", () => {
  test("passes caller props through to the root svg", () => {
    const html = renderMarkup(<Google className="size-icon" />);

    expect(html).toContain('class="size-icon"');
  });
});
